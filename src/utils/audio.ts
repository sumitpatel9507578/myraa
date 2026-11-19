/**
 * Audio processing utilities for real-time bidirectional streaming
 * Supports:
 * - Native hardware microphone capture with downsampling to 16kHz Int16 PCM
 * - 24kHz PCM playback with gapless scheduling
 * - Sub-millisecond barge-in instant interruption
 * - Real-time amplitude metering
 * - Integrated Web Speech API fallback for dual-engine speech capture (Hindi + English)
 */

export function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === 16000) return input;
  const ratio = inputSampleRate / 16000;
  const newLength = Math.round(input.length / ratio);
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const originIdx = i * ratio;
    const leftIdx = Math.floor(originIdx);
    const rightIdx = Math.min(leftIdx + 1, input.length - 1);
    const weight = originIdx - leftIdx;
    result[i] = input[leftIdx] * (1 - weight) + input[rightIdx] * weight;
  }
  return result;
}

export function float32ToInt16PCM(float32Array: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(float32Array.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32Array.length; i++) {
    // Clamp to -1.0 .. 1.0
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); // Little-endian
  }
  return buffer;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

export class LiveAudioManager {
  private inputAudioCtx: AudioContext | null = null;
  private outputAudioCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private inputSource: MediaStreamAudioSourceNode | null = null;

  // Playback queue & scheduling
  private nextStartTime = 0;
  private activeSourceNodes: AudioBufferSourceNode[] = [];
  private isPlaying = false;

  // Analyser & master gain nodes for visualization & volume control
  private inputAnalyser: AnalyserNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private outputGainNode: GainNode | null = null;
  private masterVolume = 0.82;

  // Speech Recognition fallback (Web Speech API)
  private recognition: any = null;

  // Callbacks
  private onAudioDataCallback: ((base64Pcm: string) => void) | null = null;
  private onInputLevelCallback: ((level: number) => void) | null = null;
  private onOutputLevelCallback: ((level: number) => void) | null = null;
  private onSpeechStartedCallback: (() => void) | null = null;
  private onSpeechEndedCallback: (() => void) | null = null;
  private onSpeechRecognizedCallback: ((text: string) => void) | null = null;
  private onFrequencyDataCallback: ((inputBins: number[], outputBins: number[]) => void) | null = null;

  private isListening = false;
  private levelAnimFrameId: number | null = null;

  constructor() {}

  public setCallbacks(options: {
    onAudioData?: (base64Pcm: string) => void;
    onInputLevel?: (level: number) => void;
    onOutputLevel?: (level: number) => void;
    onSpeechStarted?: () => void;
    onSpeechEnded?: () => void;
    onSpeechRecognized?: (text: string) => void;
    onFrequencyData?: (inputBins: number[], outputBins: number[]) => void;
  }) {
    if (options.onAudioData) this.onAudioDataCallback = options.onAudioData;
    if (options.onInputLevel) this.onInputLevelCallback = options.onInputLevel;
    if (options.onOutputLevel) this.onOutputLevelCallback = options.onOutputLevel;
    if (options.onSpeechStarted) this.onSpeechStartedCallback = options.onSpeechStarted;
    if (options.onSpeechEnded) this.onSpeechEndedCallback = options.onSpeechEnded;
    if (options.onSpeechRecognized) this.onSpeechRecognizedCallback = options.onSpeechRecognized;
    if (options.onFrequencyData) this.onFrequencyDataCallback = options.onFrequencyData;
  }

  /**
   * Initializes output audio context (24kHz standard for Gemini voice)
   */
  public async initAudioContexts(): Promise<void> {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!this.outputAudioCtx || this.outputAudioCtx.state === 'closed') {
      try {
        this.outputAudioCtx = new AudioContextClass({ sampleRate: 24000 });
      } catch {
        // Fallback if fixed 24kHz is not allowed by hardware
        this.outputAudioCtx = new AudioContextClass();
      }
      this.outputAnalyser = this.outputAudioCtx.createAnalyser();
      this.outputAnalyser.fftSize = 256;
      this.outputAnalyser.smoothingTimeConstant = 0.5;
      this.outputGainNode = this.outputAudioCtx.createGain();
      this.outputGainNode.gain.value = this.masterVolume;
      this.outputAnalyser.connect(this.outputGainNode);
      this.outputGainNode.connect(this.outputAudioCtx.destination);
    }

    if (this.outputAudioCtx.state === 'suspended') {
      await this.outputAudioCtx.resume();
    }
  }

  public setOutputVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.masterVolume = clamped;
    if (this.outputGainNode && this.outputAudioCtx) {
      this.outputGainNode.gain.setTargetAtTime(clamped, this.outputAudioCtx.currentTime, 0.02);
    }
  }

  /**
   * Start recording from microphone with resilient hardware compatibility
   */
  public async startMicrophone(): Promise<void> {
    await this.initAudioContexts();

    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    // Use default hardware sample rate to avoid NotSupportedError or OverconstrainedError
    if (!this.inputAudioCtx || this.inputAudioCtx.state === 'closed') {
      this.inputAudioCtx = new AudioContextClass();
    }

    if (this.inputAudioCtx.state === 'suspended') {
      await this.inputAudioCtx.resume();
    }

    const nativeSampleRate = this.inputAudioCtx.sampleRate;
    console.log('[LiveAudio] Native input sample rate:', nativeSampleRate);

    // Request microphone stream with clean fallback options
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (e1) {
      console.warn('[LiveAudio] Retrying with plain audio: true');
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }

    this.inputSource = this.inputAudioCtx.createMediaStreamSource(this.mediaStream);
    this.inputAnalyser = this.inputAudioCtx.createAnalyser();
    this.inputAnalyser.fftSize = 256;
    this.inputAnalyser.smoothingTimeConstant = 0.3;
    this.inputSource.connect(this.inputAnalyser);

    // Buffer size 4096 gives reliable continuous chunks across all browsers
    this.processor = this.inputAudioCtx.createScriptProcessor(4096, 1, 1);

    this.processor.onaudioprocess = (e) => {
      if (!this.isListening) return;

      const rawInput = e.inputBuffer.getChannelData(0);

      // Measure volume level (RMS)
      let sum = 0;
      for (let i = 0; i < rawInput.length; i++) {
        sum += rawInput[i] * rawInput[i];
      }
      const rms = Math.sqrt(sum / rawInput.length);

      // Resample native rate (e.g. 44.1k/48k) to 16000Hz PCM required by Gemini Live
      const resampled16k = downsampleTo16k(rawInput, nativeSampleRate);
      const pcmBuffer = float32ToInt16PCM(resampled16k);
      const base64 = arrayBufferToBase64(pcmBuffer);

      if (this.onAudioDataCallback) {
        this.onAudioDataCallback(base64);
      }
    };

    this.inputSource.connect(this.processor);
    const silentGain = this.inputAudioCtx.createGain();
    silentGain.gain.value = 0;
    this.processor.connect(silentGain);
    silentGain.connect(this.inputAudioCtx.destination);

    this.isListening = true;
    this.startLevelLoop();

    // Start Web Speech API listener in parallel for guaranteed instant text capture
    this.startSpeechRecognition();
  }

  /**
   * Browser SpeechRecognition listener for seamless Hindi + English voice recognition
   */
  private startSpeechRecognition(): void {
    const SpeechRecognitionClass =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      console.log('[LiveAudio] Web Speech API not supported on this browser');
      return;
    }

    try {
      this.recognition = new SpeechRecognitionClass();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      // Support Hindi and English
      this.recognition.lang = 'hi-IN';

      this.recognition.onresult = (event: any) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }

        if (finalTranscript.trim() && this.onSpeechRecognizedCallback) {
          console.log('[WebSpeech] Recognized final text:', finalTranscript.trim());
          this.onSpeechRecognizedCallback(finalTranscript.trim());
        }
      };

      this.recognition.onerror = (err: any) => {
        // Continuous recognition error can be benign (e.g. 'no-speech')
        if (err.error !== 'no-speech') {
          console.warn('[WebSpeech] Speech recognition notice:', err.error);
        }
      };

      this.recognition.onend = () => {
        if (this.isListening) {
          try {
            this.recognition?.start();
          } catch {
            // ignore
          }
        }
      };

      this.recognition.start();
      console.log('[WebSpeech] Recognition started');
    } catch (err) {
      console.warn('[WebSpeech] Could not start speech recognition:', err);
    }
  }

  /**
   * Stop microphone input and speech recognition
   */
  public stopMicrophone(): void {
    this.isListening = false;

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    if (this.processor) {
      this.processor.disconnect();
      this.processor = null;
    }
    if (this.inputSource) {
      this.inputSource.disconnect();
      this.inputSource = null;
    }
    if (this.inputAudioCtx && this.inputAudioCtx.state !== 'closed') {
      this.inputAudioCtx.close();
      this.inputAudioCtx = null;
    }
    if (this.levelAnimFrameId !== null) {
      cancelAnimationFrame(this.levelAnimFrameId);
      this.levelAnimFrameId = null;
    }
  }

  /**
   * Enqueue 24kHz PCM audio chunk for gapless playback
   */
  public async playAudioChunk(base64Pcm: string): Promise<void> {
    if (!this.outputAudioCtx || this.outputAudioCtx.state === 'closed') {
      await this.initAudioContexts();
    }

    if (!this.outputAudioCtx || !this.outputAnalyser) return;

    if (this.outputAudioCtx.state === 'suspended') {
      try {
        await this.outputAudioCtx.resume();
      } catch (err) {
        console.warn('[LiveAudio] AudioContext resume note:', err);
      }
    }

    try {
      const buffer = base64ToArrayBuffer(base64Pcm);
      const dataView = new DataView(buffer);
      const sampleCount = buffer.byteLength / 2;
      const float32Samples = new Float32Array(sampleCount);

      for (let i = 0; i < sampleCount; i++) {
        const int16 = dataView.getInt16(i * 2, true); // Little-endian
        float32Samples[i] = int16 / 32768.0;
      }

      // Live model output is 24000Hz
      const audioBuffer = this.outputAudioCtx.createBuffer(1, sampleCount, 24000);
      audioBuffer.copyToChannel(float32Samples, 0);

      const sourceNode = this.outputAudioCtx.createBufferSource();
      sourceNode.buffer = audioBuffer;
      sourceNode.connect(this.outputAnalyser);

      const currentTime = this.outputAudioCtx.currentTime;
      const startTime = Math.max(currentTime, this.nextStartTime);
      sourceNode.start(startTime);

      this.nextStartTime = startTime + audioBuffer.duration;
      this.activeSourceNodes.push(sourceNode);

      if (!this.isPlaying) {
        this.isPlaying = true;
        this.onSpeechStartedCallback?.();
      }

      sourceNode.onended = () => {
        const index = this.activeSourceNodes.indexOf(sourceNode);
        if (index > -1) {
          this.activeSourceNodes.splice(index, 1);
        }
        if (this.activeSourceNodes.length === 0) {
          this.isPlaying = false;
          this.onSpeechEndedCallback?.();
        }
      };
    } catch (err) {
      console.error('Error playing audio chunk:', err);
    }
  }

  /**
   * Barge-in interruption: Immediately aborts any ongoing speech playback
   */
  public interrupt(): void {
    for (const source of this.activeSourceNodes) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Ignore if already stopped
      }
    }
    this.activeSourceNodes = [];
    if (this.outputAudioCtx) {
      this.nextStartTime = this.outputAudioCtx.currentTime;
    } else {
      this.nextStartTime = 0;
    }
    this.isPlaying = false;
    this.onSpeechEndedCallback?.();
  }

  public isCompanionSpeaking(): boolean {
    return this.isPlaying;
  }

  /**
   * Continuous level monitoring for UI visualizer
   */
  private startLevelLoop(): void {
    const updateLevels = () => {
      // 1. Measure input level & frequency analysis
      let inputBins: number[] = [];
      if (this.inputAnalyser && this.isListening) {
        const dataArray = new Uint8Array(this.inputAnalyser.frequencyBinCount);
        this.inputAnalyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(1, avg / 100);
        this.onInputLevelCallback?.(normalized);

        // Group into 24 frequency bands (bass -> mid -> treble)
        const binCount = 24;
        inputBins = new Array(binCount);
        const chunkSize = Math.max(1, Math.floor(dataArray.length / binCount));
        for (let b = 0; b < binCount; b++) {
          let bSum = 0;
          const start = b * chunkSize;
          const end = Math.min(dataArray.length, (b + 1) * chunkSize);
          for (let k = start; k < end; k++) {
            bSum += dataArray[k];
          }
          inputBins[b] = Math.min(1, (bSum / (end - start)) / 255);
        }
      } else {
        this.onInputLevelCallback?.(0);
      }

      // 2. Measure output level & frequency analysis
      let outputBins: number[] = [];
      if (this.outputAnalyser && this.isPlaying) {
        const dataArray = new Uint8Array(this.outputAnalyser.frequencyBinCount);
        this.outputAnalyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(1, avg / 120);
        this.onOutputLevelCallback?.(normalized);

        // Group into 24 frequency bands
        const binCount = 24;
        outputBins = new Array(binCount);
        const chunkSize = Math.max(1, Math.floor(dataArray.length / binCount));
        for (let b = 0; b < binCount; b++) {
          let bSum = 0;
          const start = b * chunkSize;
          const end = Math.min(dataArray.length, (b + 1) * chunkSize);
          for (let k = start; k < end; k++) {
            bSum += dataArray[k];
          }
          outputBins[b] = Math.min(1, (bSum / (end - start)) / 255);
        }
      } else {
        this.onOutputLevelCallback?.(0);
      }

      if (inputBins.length > 0 || outputBins.length > 0) {
        this.onFrequencyDataCallback?.(inputBins, outputBins);
      }

      this.levelAnimFrameId = requestAnimationFrame(updateLevels);
    };

    this.levelAnimFrameId = requestAnimationFrame(updateLevels);
  }

  public getInputFrequencyBins(binCount: number = 24): number[] {
    if (!this.inputAnalyser || !this.isListening) return new Array(binCount).fill(0);
    const dataArray = new Uint8Array(this.inputAnalyser.frequencyBinCount);
    this.inputAnalyser.getByteFrequencyData(dataArray);
    const bins = new Array(binCount);
    const chunkSize = Math.max(1, Math.floor(dataArray.length / binCount));
    for (let b = 0; b < binCount; b++) {
      let bSum = 0;
      const start = b * chunkSize;
      const end = Math.min(dataArray.length, (b + 1) * chunkSize);
      for (let k = start; k < end; k++) {
        bSum += dataArray[k];
      }
      bins[b] = Math.min(1, (bSum / (end - start)) / 255);
    }
    return bins;
  }

  public getOutputFrequencyBins(binCount: number = 24): number[] {
    if (!this.outputAnalyser || !this.isPlaying) return new Array(binCount).fill(0);
    const dataArray = new Uint8Array(this.outputAnalyser.frequencyBinCount);
    this.outputAnalyser.getByteFrequencyData(dataArray);
    const bins = new Array(binCount);
    const chunkSize = Math.max(1, Math.floor(dataArray.length / binCount));
    for (let b = 0; b < binCount; b++) {
      let bSum = 0;
      const start = b * chunkSize;
      const end = Math.min(dataArray.length, (b + 1) * chunkSize);
      for (let k = start; k < end; k++) {
        bSum += dataArray[k];
      }
      bins[b] = Math.min(1, (bSum / (end - start)) / 255);
    }
    return bins;
  }

  public cleanup(): void {
    this.interrupt();
    this.stopMicrophone();
    if (this.outputAudioCtx && this.outputAudioCtx.state !== 'closed') {
      this.outputAudioCtx.close();
      this.outputAudioCtx = null;
    }
  }
}
