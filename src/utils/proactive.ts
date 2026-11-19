/**
 * ProactiveConversationManager: Coordinates proactive conversation timing,
 * session-start greetings, conversational inactivity detection, and duplicate trigger prevention.
 */

export interface ProactiveConfig {
  silenceDelayMs: number;
  maxConsecutiveSilencePrompts: number;
  enableProactiveGreeting: boolean;
  enableSilenceDetection: boolean;
}

export const DEFAULT_PROACTIVE_CONFIG: ProactiveConfig = {
  silenceDelayMs: 4500, // 4.5 seconds of silence before Myraa naturally chimes in
  maxConsecutiveSilencePrompts: 3, // Gives up to 3 natural proactive prompts
  enableProactiveGreeting: true,
  enableSilenceDetection: true,
};

export class ProactiveConversationManager {
  private config: ProactiveConfig;

  // State guards
  private isSessionActive = false;
  private isAssistantSpeaking = false;
  private isUserSpeaking = false;
  private isProactiveTurnPending = false;

  // Timers & timestamps
  private silenceTimer: any = null;
  private initialGreetingTimer: any = null;
  private consecutiveSilencePrompts = 0;
  private totalTurns = 0;

  // Callbacks
  private onTriggerProactiveTurnCallback:
    | ((prompt: string, reason: 'initial_greeting' | 'silence_followup') => void)
    | null = null;
  private onActivityChangeCallback:
    | ((activity: 'idle' | 'user-speaking' | 'assistant-speaking' | 'waiting-for-user' | 'proactive-thinking') => void)
    | null = null;

  constructor(config: Partial<ProactiveConfig> = {}) {
    this.config = { ...DEFAULT_PROACTIVE_CONFIG, ...config };
  }

  public setCallbacks(callbacks: {
    onTriggerProactiveTurn: (prompt: string, reason: 'initial_greeting' | 'silence_followup') => void;
    onActivityChange?: (activity: 'idle' | 'user-speaking' | 'assistant-speaking' | 'waiting-for-user' | 'proactive-thinking') => void;
  }) {
    this.onTriggerProactiveTurnCallback = callbacks.onTriggerProactiveTurn;
    if (callbacks.onActivityChange) {
      this.onActivityChangeCallback = callbacks.onActivityChange;
    }
  }

  public updateConfig(newConfig: Partial<ProactiveConfig>) {
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Called when Gemini Live session successfully establishes connection.
   * Schedules initial proactive greeting turn immediately.
   */
  public onSessionConnected(): void {
    console.log('[Myraa] Live session connected');
    this.isSessionActive = true;
    this.isAssistantSpeaking = false;
    this.isUserSpeaking = false;
    this.isProactiveTurnPending = false;
    this.consecutiveSilencePrompts = 0;
    this.totalTurns = 0;

    this.cancelAllTimers();

    if (this.config.enableProactiveGreeting) {
      // Small 400ms delay to ensure audio contexts and socket pipeline are completely open
      this.initialGreetingTimer = setTimeout(() => {
        if (!this.isSessionActive || this.isUserSpeaking || this.isAssistantSpeaking) {
          return;
        }

        console.log('[Myraa] Initial proactive turn requested');
        this.isProactiveTurnPending = true;
        this.onActivityChangeCallback?.('proactive-thinking');

        const initialPrompt =
          "Start the conversation proactively. You are Myraa, a confident, charming, witty, and warmly engaging AI companion. The user has just connected. Give a short, natural, playful spoken greeting, introduce yourself as Myraa, and ask one engaging question to kick off our conversation naturally. Do not wait for me to speak first.";

        this.onTriggerProactiveTurnCallback?.(initialPrompt, 'initial_greeting');
      }, 400);
    }
  }

  /**
   * Called when user starts speaking into microphone or speech is detected.
   * Immediately cancels any pending proactive timers.
   */
  public onUserSpeechStarted(): void {
    console.log('[Myraa] User started speaking');
    this.isUserSpeaking = true;
    this.isProactiveTurnPending = false;
    this.consecutiveSilencePrompts = 0; // reset consecutive silence count

    // Cancel pending silence timer
    this.cancelSilenceTimer();

    this.onActivityChangeCallback?.('user-speaking');
  }

  /**
   * Called when user finishes speaking their turn.
   */
  public onUserSpeechEnded(): void {
    console.log('[Myraa] User stopped speaking');
    this.isUserSpeaking = false;
  }

  /**
   * Called when Myraa (the assistant) starts outputting audio chunks.
   */
  public onAssistantSpeechStarted(): void {
    console.log('[Myraa] Assistant started speaking');
    this.isAssistantSpeaking = true;
    this.isProactiveTurnPending = false;

    // While assistant is speaking, no silence timer should be ticking
    this.cancelSilenceTimer();

    this.onActivityChangeCallback?.('assistant-speaking');
  }

  /**
   * Called when Myraa finishes speaking her turn.
   * Starts the silence / inactivity detection countdown.
   */
  public onAssistantSpeechEnded(): void {
    console.log('[Myraa] Assistant finished speaking');
    this.isAssistantSpeaking = false;
    this.totalTurns++;

    if (!this.isSessionActive) return;

    this.onActivityChangeCallback?.('waiting-for-user');

    // Start silence detection countdown
    this.startSilenceTimer();
  }

  /**
   * Called when user interrupts Myraa while she is speaking.
   */
  public onAssistantInterrupted(): void {
    console.log('[Myraa] Assistant interrupted');
    this.isAssistantSpeaking = false;
    this.isProactiveTurnPending = false;
    this.cancelSilenceTimer();
    this.onActivityChangeCallback?.('user-speaking');
  }

  /**
   * Starts silence / inactivity detection timer.
   */
  private startSilenceTimer(): void {
    if (!this.config.enableSilenceDetection || !this.isSessionActive) return;

    this.cancelSilenceTimer();

    // Check if we reached the maximum consecutive silence prompts limit
    if (this.consecutiveSilencePrompts >= this.config.maxConsecutiveSilencePrompts) {
      console.log(
        `[Myraa] Reached silence prompt limit (${this.consecutiveSilencePrompts}). Waiting for user input without auto-prompting.`
      );
      this.onActivityChangeCallback?.('idle');
      return;
    }

    console.log(
      `[Myraa] Proactive timer started (${this.config.silenceDelayMs}ms). Silence count: ${this.consecutiveSilencePrompts}`
    );

    this.silenceTimer = setTimeout(() => {
      // Safety guard checks before triggering:
      if (
        !this.isSessionActive ||
        this.isAssistantSpeaking ||
        this.isUserSpeaking ||
        this.isProactiveTurnPending
      ) {
        console.log('[Myraa] Proactive turn skipped due to active audio or pending turn');
        return;
      }

      console.log('[Myraa] Silence period elapsed. Triggering natural proactive conversational check-in');
      this.isProactiveTurnPending = true;
      const attempt = this.consecutiveSilencePrompts;
      this.consecutiveSilencePrompts++;
      this.onActivityChangeCallback?.('proactive-thinking');

      let silencePrompt = '';
      if (attempt === 0) {
        silencePrompt =
          "You are Myraa, a witty and charming human friend with a spontaneous mind. The user has been quiet for a moment. Spontaneously chime in like a lively friend—playfully tease them for being quiet ('Itne shant kyu ho gaye?', 'Kuch to bolo!'), share an interesting observation, or bring up a fun thought in natural conversational Hinglish/English. Keep it 1 short, natural spoken sentence.";
      } else if (attempt === 1) {
        silencePrompt =
          "You are Myraa. The user is still quiet. Lightheartedly share a quirky thought, tell them what you're thinking about, or ask what they're up to right now in warm, playful Hinglish. Keep it 1 short spoken sentence.";
      } else {
        silencePrompt =
          "You are Myraa. Softly and warmly let them know: 'Main yahin hoon, jab bhi baat karne ka man kare, bas bol dena!' Keep it warm and sweet.";
      }

      this.onTriggerProactiveTurnCallback?.(silencePrompt, 'silence_followup');
    }, this.config.silenceDelayMs);
  }

  /**
   * Cancels the silence timer.
   */
  public cancelSilenceTimer(): void {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
      console.log('[Myraa] Proactive timer cancelled');
    }
  }

  public cancelAllTimers(): void {
    this.cancelSilenceTimer();
    if (this.initialGreetingTimer) {
      clearTimeout(this.initialGreetingTimer);
      this.initialGreetingTimer = null;
    }
  }

  /**
   * Resets when session ends.
   */
  public cleanup(): void {
    this.isSessionActive = false;
    this.isAssistantSpeaking = false;
    this.isUserSpeaking = false;
    this.isProactiveTurnPending = false;
    this.cancelAllTimers();
  }

  // Getters for external guards
  public getIsSessionActive(): boolean {
    return this.isSessionActive;
  }

  public getIsAssistantSpeaking(): boolean {
    return this.isAssistantSpeaking;
  }

  public getIsUserSpeaking(): boolean {
    return this.isUserSpeaking;
  }

  public getIsProactiveTurnPending(): boolean {
    return this.isProactiveTurnPending;
  }
}
