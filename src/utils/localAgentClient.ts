/**
 * LocalAgentClient: Communicates securely from Myraa Web Frontend
 * with the Local Windows Agent running at http://127.0.0.1:5050.
 */

export interface AgentStatus {
  isConnected: boolean;
  platform?: string;
  version?: string;
  url: string;
  transport?: 'IPC (Direct)' | 'HTTP (Localhost)';
  isElectron?: boolean;
  lastChecked: number;
}

export interface AgentExecutionResult {
  success: boolean;
  message?: string;
  data?: any;
  error?: string;
  requiresConfirmation?: boolean;
  actionId?: string;
  confirmationPrompt?: string;
}

export interface MicAudioPayload {
  pcmBase64: string;
  level: number;
  bins: number[];
  driver?: string;
}

const DEFAULT_AGENT_URL = 'http://127.0.0.1:5050';
const TOKEN_STORAGE_KEY = 'myraa_local_agent_token';

// Extend window interface for Electron API
declare global {
  interface Window {
    electronAPI?: {
      isElectron: boolean;
      executeTool: (tool: string, args: Record<string, any>) => Promise<AgentExecutionResult>;
      confirmAction: (actionId: string, confirmed: boolean) => Promise<AgentExecutionResult>;
      getStatus: () => Promise<any>;
      getAuditLogs: (limit?: number) => Promise<any[]>;
      clearAuditLogs: () => Promise<boolean>;
      minimizeWindow: () => Promise<void>;
      maximizeWindow: () => Promise<void>;
      closeWindow: () => Promise<void>;
      isMaximized: () => Promise<boolean>;
      getLoginItemSettings: () => Promise<boolean>;
      setLoginItemSettings: (openAtLogin: boolean) => Promise<boolean>;
      startPythonMic?: (opts?: { device?: number | string }) => Promise<AgentExecutionResult>;
      stopPythonMic?: () => Promise<AgentExecutionResult>;
      listAudioDevices?: () => Promise<AgentExecutionResult>;
      onMicAudio?: (callback: (data: MicAudioPayload) => void) => () => void;
      onMicError?: (callback: (data: { error: string }) => void) => () => void;
      onConfirmationNeeded: (callback: (data: any) => void) => () => void;
      onAgentStatus: (callback: (data: any) => void) => () => void;
      onTrayAction: (callback: (action: string) => void) => () => void;
    };
  }
}

export class LocalAgentClient {
  private static instance: LocalAgentClient | null = null;
  private agentUrl = DEFAULT_AGENT_URL;
  private token: string | null = null;
  private isConnected = false;
  private isElectron = false;
  private platform = 'windows';
  private healthIntervalId: any = null;
  private micWs: WebSocket | null = null;

  // Listeners for UI state
  private onStatusChangeListeners: Array<(status: AgentStatus) => void> = [];
  private onConfirmationNeededListeners: Array<(pending: { actionId: string; prompt: string; tool: string }) => void> = [];
  private onMicAudioListeners: Array<(data: MicAudioPayload) => void> = [];
  private onMicErrorListeners: Array<(err: { error: string }) => void> = [];

  constructor() {
    if (typeof window !== 'undefined') {
      this.isElectron = Boolean(window.electronAPI?.isElectron);

      if (this.isElectron) {
        console.log('[LocalAgentClient] Initialized in Electron Standalone Mode (Direct IPC)');
        this.isConnected = true;
        this.platform = 'windows';
        window.electronAPI?.onConfirmationNeeded((pending) => {
          this.onConfirmationNeededListeners.forEach((l) => l(pending));
        });
        window.electronAPI?.onMicAudio?.((payload) => {
          this.onMicAudioListeners.forEach((l) => l(payload));
        });
        window.electronAPI?.onMicError?.((errPayload) => {
          this.onMicErrorListeners.forEach((l) => l(errPayload));
        });
      } else {
        try {
          this.token = localStorage.getItem(TOKEN_STORAGE_KEY);
        } catch {
          this.token = null;
        }
        this.startHealthCheck();
      }
    }
  }

  public static getInstance(): LocalAgentClient {
    if (!this.instance) {
      this.instance = new LocalAgentClient();
    }
    return this.instance;
  }

  public isStandaloneElectron(): boolean {
    return this.isElectron;
  }

  public setAgentUrl(url: string) {
    this.agentUrl = url.replace(/\/+$/, '');
    this.checkHealth();
  }

  public setToken(token: string) {
    this.token = token.trim();
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(TOKEN_STORAGE_KEY, this.token);
      } catch {
        // Ignore restricted storage errors
      }
    }
    this.checkHealth();
  }

  public getToken(): string | null {
    return this.token;
  }

  public getStatus(): AgentStatus {
    return {
      isConnected: this.isConnected,
      platform: this.platform,
      url: this.isElectron ? 'ipc://standalone-process' : this.agentUrl,
      transport: this.isElectron ? 'IPC (Direct)' : 'HTTP (Localhost)',
      isElectron: this.isElectron,
      lastChecked: Date.now(),
    };
  }

  public onStatusChange(callback: (status: AgentStatus) => void): () => void {
    this.onStatusChangeListeners.push(callback);
    callback(this.getStatus());
    return () => {
      this.onStatusChangeListeners = this.onStatusChangeListeners.filter((l) => l !== callback);
    };
  }

  public onConfirmationNeeded(
    callback: (pending: { actionId: string; prompt: string; tool: string }) => void
  ): () => void {
    this.onConfirmationNeededListeners.push(callback);
    return () => {
      this.onConfirmationNeededListeners = this.onConfirmationNeededListeners.filter((l) => l !== callback);
    };
  }

  public onMicAudio(callback: (payload: MicAudioPayload) => void): () => void {
    this.onMicAudioListeners.push(callback);
    return () => {
      this.onMicAudioListeners = this.onMicAudioListeners.filter((l) => l !== callback);
    };
  }

  public onMicError(callback: (err: { error: string }) => void): () => void {
    this.onMicErrorListeners.push(callback);
    return () => {
      this.onMicErrorListeners = this.onMicErrorListeners.filter((l) => l !== callback);
    };
  }

  /**
   * Health probe to verify local agent presence and automatically obtain local token if on localhost.
   */
  public async checkHealth(): Promise<boolean> {
    // If in Electron, IPC is always directly healthy and requires zero tokens
    if (typeof window !== 'undefined' && window.electronAPI?.isElectron) {
      this.isConnected = true;
      this.platform = 'windows';
      this.notifyStatus();
      return true;
    }

    try {
      const res = await fetch(`${this.agentUrl}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(2500),
      });

      if (res.ok) {
        const data = await res.json();
        this.isConnected = true;
        this.platform = data.platform || 'windows';

        // Auto-pairing: fetch token directly from local agent
        if (!this.token) {
          try {
            const tokenRes = await fetch(`${this.agentUrl}/auth/token`, {
              signal: AbortSignal.timeout(2500),
            });
            if (tokenRes.ok) {
              const tokenData = await tokenRes.json();
              if (tokenData.token) {
                console.log('[LocalAgentClient] Auto-pairing: Successfully obtained local agent token!');
                this.setToken(tokenData.token);
              }
            }
          } catch {
            // Ignore token discovery failure
          }
        }

        this.notifyStatus();
        return true;
      }
    } catch {
      // Local agent not running or unreachable
    }

    if (this.isConnected) {
      this.isConnected = false;
      this.notifyStatus();
    }
    return false;
  }

  /**
   * Dispatches a tool to the Local Windows Agent.
   * If in Electron, uses direct IPC without token overhead.
   */
  public async executeTool(tool: string, args: Record<string, any> = {}): Promise<AgentExecutionResult> {
    // 1. Electron Direct IPC Execution (Zero Token Overhead)
    if (typeof window !== 'undefined' && window.electronAPI?.executeTool) {
      console.log(`[LocalAgentClient] Executing via Electron IPC: ${tool}`, args);
      try {
        const result = await window.electronAPI.executeTool(tool, args);
        return result;
      } catch (ipcErr: any) {
        console.error(`[LocalAgentClient] Electron IPC error for "${tool}":`, ipcErr);
        return {
          success: false,
          error: `Desktop IPC error: ${ipcErr.message || 'Execution failed'}`,
        };
      }
    }

    // 2. HTTP Fallback (for browser/web preview)
    if (!this.isConnected) {
      await this.checkHealth();
    }

    if (!this.isConnected) {
      return {
        success: false,
        error: `The Myraa Local Windows Agent is not currently reachable on ${this.agentUrl}. Start it with 'start-agent.bat' or double-click Myraa.exe.`,
      };
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (this.token) {
        headers['Authorization'] = `Bearer ${this.token}`;
      }

      console.log(`[LocalAgentClient] Sending tool "${tool}" to ${this.agentUrl}/execute`, args);

      let res = await fetch(`${this.agentUrl}/execute`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ tool, args }),
        signal: AbortSignal.timeout(35000),
      });

      // Handle 401 unauthorized: attempt auto-pairing recovery
      if (res.status === 401) {
        console.warn('[LocalAgentClient] 401 Unauthorized. Attempting auto-pairing from /auth/token...');
        try {
          const tokenRes = await fetch(`${this.agentUrl}/auth/token`, {
            signal: AbortSignal.timeout(2500),
          });
          if (tokenRes.ok) {
            const tokenData = await tokenRes.json();
            if (tokenData.token && tokenData.token !== this.token) {
              console.log('[LocalAgentClient] Successfully recovered active token from local agent! Retrying...');
              this.setToken(tokenData.token);
              headers['Authorization'] = `Bearer ${tokenData.token}`;
              res = await fetch(`${this.agentUrl}/execute`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ tool, args }),
                signal: AbortSignal.timeout(35000),
              });
            }
          }
        } catch (recoveryErr) {
          console.warn('[LocalAgentClient] Auto-pairing recovery failed:', recoveryErr);
        }
      }

      const data = await res.json();

      // If confirmation is required, notify listeners
      if (data.requiresConfirmation && data.actionId) {
        this.onConfirmationNeededListeners.forEach((l) =>
          l({
            actionId: data.actionId,
            prompt: data.confirmationPrompt || 'Confirmation required',
            tool,
          })
        );
      }

      return data;
    } catch (err: any) {
      console.error(`[LocalAgentClient] Execution error for "${tool}":`, err);
      return {
        success: false,
        error: `Could not reach local Windows agent: ${err.message}`,
      };
    }
  }

  /**
   * Confirms or rejects a pending action (for voice or UI confirmation).
   */
  public async confirmAction(actionId: string, confirmed: boolean): Promise<AgentExecutionResult> {
    if (typeof window !== 'undefined' && window.electronAPI?.confirmAction) {
      return await window.electronAPI.confirmAction(actionId, confirmed);
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (this.token) {
        headers['Authorization'] = `Bearer ${this.token}`;
      }

      const res = await fetch(`${this.agentUrl}/confirm`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ actionId, confirmed }),
        signal: AbortSignal.timeout(20000),
      });

      return await res.json();
    } catch (err: any) {
      return {
        success: false,
        error: `Failed to communicate confirmation: ${err.message}`,
      };
    }
  }

  /**
   * Fetches recent security audit logs from the local agent or Electron Main.
   */
  public async getAuditLogs(limit: number = 30): Promise<any[]> {
    if (typeof window !== 'undefined' && window.electronAPI?.getAuditLogs) {
      return await window.electronAPI.getAuditLogs(limit);
    }

    try {
      const headers: Record<string, string> = {};
      if (this.token) {
        headers['Authorization'] = `Bearer ${this.token}`;
      }
      const res = await fetch(`${this.agentUrl}/audit-logs?limit=${limit}`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = await res.json();
        return data.logs || [];
      }
    } catch (err) {
      console.warn('[LocalAgentClient] Failed to fetch audit logs:', err);
    }
    return [];
  }

  /**
   * Clears security audit logs on the local agent or Electron Main.
   */
  public async clearAuditLogs(): Promise<boolean> {
    if (typeof window !== 'undefined' && window.electronAPI?.clearAuditLogs) {
      return await window.electronAPI.clearAuditLogs();
    }

    try {
      const headers: Record<string, string> = {};
      if (this.token) {
        headers['Authorization'] = `Bearer ${this.token}`;
      }
      const res = await fetch(`${this.agentUrl}/audit-logs/clear`, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(5000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  private async ensureMicStreamSocket(): Promise<boolean> {
    if (this.isElectron) return true;
    if (this.micWs && this.micWs.readyState === WebSocket.OPEN) return true;

    if (!this.isConnected) {
      await this.checkHealth();
    }
    if (!this.isConnected) return false;

    const wsBase = this.agentUrl.replace(/^http/i, 'ws');
    const tokenQuery = this.token ? `?token=${encodeURIComponent(this.token)}` : '';
    const wsUrl = `${wsBase}/mic-stream${tokenQuery}`;

    return new Promise<boolean>((resolve) => {
      try {
        if (this.micWs) {
          try {
            this.micWs.close();
          } catch {}
        }
        const ws = new WebSocket(wsUrl);
        this.micWs = ws;

        const timer = setTimeout(() => {
          resolve(ws.readyState === WebSocket.OPEN);
        }, 4000);

        ws.onopen = () => {
          clearTimeout(timer);
          resolve(true);
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'mic_audio') {
              this.onMicAudioListeners.forEach((l) =>
                l({
                  pcmBase64: msg.pcmBase64,
                  level: msg.level ?? 0,
                  bins: Array.isArray(msg.bins) ? msg.bins : [],
                  driver: msg.driver,
                })
              );
            } else if (msg.type === 'mic_error') {
              this.onMicErrorListeners.forEach((l) => l({ error: msg.error || 'Python mic error' }));
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onerror = () => {
          clearTimeout(timer);
          resolve(false);
        };

        ws.onclose = () => {
          if (this.micWs === ws) {
            this.micWs = null;
          }
        };
      } catch {
        resolve(false);
      }
    });
  }

  /**
   * Starts native Python hardware microphone capture (16kHz Int16 PCM).
   */
  public async startPythonMic(device?: number | string): Promise<AgentExecutionResult> {
    if (this.isElectron && window.electronAPI?.startPythonMic) {
      return await window.electronAPI.startPythonMic(device !== undefined ? { device } : {});
    }

    const wsReady = await this.ensureMicStreamSocket();
    if (!wsReady) {
      return {
        success: false,
        error: 'Could not open Python microphone stream on local agent (127.0.0.1:5050).',
      };
    }

    return await this.executeTool('start_python_mic', device !== undefined ? { device } : {});
  }

  /**
   * Stops native Python hardware microphone capture.
   */
  public async stopPythonMic(): Promise<AgentExecutionResult> {
    if (this.isElectron && window.electronAPI?.stopPythonMic) {
      return await window.electronAPI.stopPythonMic();
    }

    const res = this.isConnected
      ? await this.executeTool('stop_python_mic', {})
      : { success: true, message: 'Python mic stopped.' };

    if (this.micWs) {
      try {
        this.micWs.close();
      } catch {}
      this.micWs = null;
    }
    return res;
  }

  /**
   * Lists audio input devices via Python.
   */
  public async listAudioDevices(): Promise<AgentExecutionResult> {
    if (this.isElectron && window.electronAPI?.listAudioDevices) {
      return await window.electronAPI.listAudioDevices();
    }
    return await this.executeTool('list_audio_devices', {});
  }

  private startHealthCheck() {
    this.checkHealth();
    this.healthIntervalId = setInterval(() => {
      this.checkHealth();
    }, 10000);
  }

  private notifyStatus() {
    const s = this.getStatus();
    this.onStatusChangeListeners.forEach((l) => l(s));
  }
}

