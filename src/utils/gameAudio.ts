/**
 * Lightweight Web Audio API sound synthesizer for Myraa Games Arcade.
 * Generates tactile wooden chess knocks, crisp captures, castling double-thuds,
 * check alerts, promotion chimes, and game-ending chords with zero external audio files.
 */

const MUTE_STORAGE_KEY = 'myraa_game_audio_muted';

class GameSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.muted = window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
      } catch {
        this.muted = false;
      }
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.noiseBuffer = null;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.12);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.015));
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.07,
    delaySec = 0,
    endFreq?: number
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  /**
   * Synthesizes a subtle tactile wooden piece-on-board thud (filtered transient + warm resonance).
   */
  private playWoodTap(
    bodyFreq: number,
    filterFreq: number,
    gainPeak = 0.14,
    delaySec = 0,
    durationSec = 0.055
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;

    // 1. Short filtered noise transient (wooden contact click)
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(2.2, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(gainPeak * 0.65, now + 0.003);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

    src.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.045);

    // 2. Warm low-mid wooden board body knock
    const osc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(bodyFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(55, bodyFreq * 0.45), now + durationSec);

    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(gainPeak, now + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  /** Standard chess move: crisp, soft wooden thud */
  public playMove() {
    this.playWoodTap(195, 1150, 0.15, 0, 0.055);
  }

  /** Capture move: sharper two-stage wooden snap & strike */
  public playCapture() {
    this.playWoodTap(265, 1950, 0.17, 0, 0.045);
    this.playWoodTap(150, 920, 0.16, 0.022, 0.068);
  }

  /** Castling: two staggered wooden piece placements (King + Rook) */
  public playCastle() {
    this.playWoodTap(190, 1100, 0.14, 0, 0.055);
    this.playWoodTap(215, 1300, 0.14, 0.085, 0.055);
  }

  /** Pawn promotion: tactile tap followed by warm ascending sparkle */
  public playPromote() {
    this.playWoodTap(220, 1350, 0.13, 0, 0.05);
    this.playTone(523.25, 0.12, 'triangle', 0.055, 0.03);
    this.playTone(659.25, 0.14, 'triangle', 0.055, 0.09);
    this.playTone(783.99, 0.18, 'sine', 0.06, 0.15);
  }

  /** Check alert: wooden move tap + crisp subtle tension chime */
  public playCheck() {
    this.playWoodTap(230, 1500, 0.13, 0, 0.05);
    this.playTone(659.25, 0.14, 'triangle', 0.07, 0.015);
    this.playTone(554.37, 0.2, 'sine', 0.055, 0.095);
  }

  /** Stalemate / Draw: neutral balanced resolving two-note chime */
  public playDraw() {
    this.playWoodTap(185, 1050, 0.12, 0, 0.05);
    this.playTone(440, 0.18, 'triangle', 0.055, 0.03);
    this.playTone(440, 0.24, 'sine', 0.05, 0.15);
  }

  /** Subtle UI selection / piece pickup tap */
  public playClick() {
    this.playWoodTap(280, 1650, 0.065, 0, 0.028);
  }

  /** Tile merge sound (2048 / arcade) */
  public playMerge() {
    this.playTone(392, 0.08, 'sine', 0.06, 0, 523.25);
  }

  /** Checkmate / Victory fanfare */
  public playWin() {
    this.playWoodTap(230, 1450, 0.14, 0, 0.05);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.24, 'triangle', 0.075, 0.035 + idx * 0.085);
    });
  }

  /** Checkmate defeat / Game-over descending cadence */
  public playLose() {
    this.playWoodTap(175, 950, 0.14, 0, 0.055);
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'sine', 0.065, 0.04 + idx * 0.095);
    });
  }
}

export const gameAudio = new GameSoundEngine();
