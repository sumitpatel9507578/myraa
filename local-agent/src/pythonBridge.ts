import { spawn, exec, type ChildProcessWithoutNullStreams } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ToolExecutionResult } from './types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const PYTHON_AGENT_DIR = path.join(PROJECT_ROOT, 'python-agent');
const DAEMON_PATH = path.join(PYTHON_AGENT_DIR, 'automation_daemon.py');
const REQUIREMENTS_PATH = path.join(PYTHON_AGENT_DIR, 'requirements.txt');

interface PendingRequest {
  resolve: (value: ToolExecutionResult) => void;
  timer: ReturnType<typeof setTimeout>;
}

export interface PythonEngineStatus {
  available: boolean;
  running: boolean;
  pythonExecutable: string | null;
  pythonVersion?: string;
  packages?: Record<string, boolean>;
  missingPackages?: string[];
  fullUiAutomationReady?: boolean;
  lastError?: string;
}

export interface MicAudioEvent {
  pcmBase64: string;
  level: number;
  bins: number[];
  driver?: string;
}

export interface MicErrorEvent {
  error: string;
}

export class PythonBridge {
  private static process: ChildProcessWithoutNullStreams | null = null;
  private static pending: Map<string, PendingRequest> = new Map();
  private static micAudioListeners: Set<(data: MicAudioEvent) => void> = new Set();
  private static micErrorListeners: Set<(data: MicErrorEvent) => void> = new Set();
  private static stdoutBuffer = '';
  private static isStarting = false;
  private static readyPromise: Promise<boolean> | null = null;
  private static pythonExecutable: string | null = null;
  private static lastHealth: any = null;
  private static lastError: string | undefined = undefined;

  public static onMicAudio(listener: (data: MicAudioEvent) => void): () => void {
    this.micAudioListeners.add(listener);
    return () => {
      this.micAudioListeners.delete(listener);
    };
  }

  public static onMicError(listener: (data: MicErrorEvent) => void): () => void {
    this.micErrorListeners.add(listener);
    return () => {
      this.micErrorListeners.delete(listener);
    };
  }

  /**
   * Resolves the best Python executable (prefers local .venv, then system python).
   */
  public static resolvePythonExecutable(): string | null {
    const isWin = os.platform() === 'win32';
    const venvPython = isWin
      ? path.join(PYTHON_AGENT_DIR, '.venv', 'Scripts', 'python.exe')
      : path.join(PYTHON_AGENT_DIR, '.venv', 'bin', 'python');

    if (fs.existsSync(venvPython)) {
      return venvPython;
    }

    const candidates = isWin ? ['python', 'py', 'python3'] : ['python3', 'python'];
    return candidates[0];
  }

  /**
   * Probes candidates to find a working Python interpreter on PATH.
   */
  private static async findWorkingPython(): Promise<string | null> {
    const isWin = os.platform() === 'win32';
    const venvPython = isWin
      ? path.join(PYTHON_AGENT_DIR, '.venv', 'Scripts', 'python.exe')
      : path.join(PYTHON_AGENT_DIR, '.venv', 'bin', 'python');

    const candidates: string[] = [];
    if (fs.existsSync(venvPython)) {
      candidates.push(venvPython);
    }
    if (isWin) {
      candidates.push('python', 'py -3', 'python3');
    } else {
      candidates.push('python3', 'python');
    }

    for (const cmd of candidates) {
      const ok = await new Promise<boolean>((resolve) => {
        exec(`${cmd} --version`, { timeout: 3000 }, (err, stdout, stderr) => {
          const out = `${stdout || ''} ${stderr || ''}`;
          resolve(!err && /Python 3\./i.test(out));
        });
      });
      if (ok) {
        return cmd;
      }
    }
    return null;
  }

  /**
   * Ensures the persistent Python automation daemon is running.
   */
  public static async ensureStarted(): Promise<boolean> {
    if (this.process && !this.process.killed && this.process.exitCode === null) {
      return true;
    }

    if (this.readyPromise) {
      return this.readyPromise;
    }

    if (!fs.existsSync(DAEMON_PATH)) {
      this.lastError = `Python daemon script missing at ${DAEMON_PATH}`;
      return false;
    }

    this.readyPromise = (async () => {
      this.isStarting = true;
      try {
        const exe = await this.findWorkingPython();
        if (!exe) {
          this.lastError = 'Python 3 was not found in system PATH.';
          return false;
        }
        this.pythonExecutable = exe;

        return await new Promise<boolean>((resolve) => {
          const parts = exe.split(' ');
          const bin = parts[0];
          const baseArgs = [...parts.slice(1), '-u', DAEMON_PATH];

          const child = spawn(bin, baseArgs, {
            cwd: PYTHON_AGENT_DIR,
            stdio: ['pipe', 'pipe', 'pipe'],
            windowsHide: true,
          });

          this.process = child;
          this.stdoutBuffer = '';

          let resolvedReady = false;
          const startupTimeout = setTimeout(() => {
            if (!resolvedReady) {
              resolvedReady = true;
              this.lastError = 'Python daemon startup timed out.';
              resolve(false);
            }
          }, 5000);

          child.stdout.on('data', (chunk: Buffer) => {
            this.stdoutBuffer += chunk.toString('utf-8');
            let newlineIdx: number;
            while ((newlineIdx = this.stdoutBuffer.indexOf('\n')) !== -1) {
              const line = this.stdoutBuffer.slice(0, newlineIdx).trim();
              this.stdoutBuffer = this.stdoutBuffer.slice(newlineIdx + 1);
              if (!line) continue;

              try {
                const msg = JSON.parse(line);
                if (msg.event === 'ready') {
                  this.lastHealth = msg.health?.data || null;
                  this.lastError = undefined;
                  if (!resolvedReady) {
                    resolvedReady = true;
                    clearTimeout(startupTimeout);
                    console.log(
                      `[PythonBridge] Daemon ready (Python ${this.lastHealth?.pythonVersion || '3.x'}, UIAutomation: ${Boolean(
                        this.lastHealth?.packages?.uiautomation
                      )})`
                    );
                    resolve(true);
                  }
                  continue;
                }

                if (msg.event === 'mic_audio') {
                  const payload: MicAudioEvent = {
                    pcmBase64: msg.pcmBase64,
                    level: typeof msg.level === 'number' ? msg.level : 0,
                    bins: Array.isArray(msg.bins) ? msg.bins : [],
                    driver: msg.driver,
                  };
                  this.micAudioListeners.forEach((listener) => {
                    try {
                      listener(payload);
                    } catch {
                      // ignore listener errors
                    }
                  });
                  continue;
                }

                if (msg.event === 'mic_error') {
                  const errPayload: MicErrorEvent = {
                    error: String(msg.error || 'Unknown Python microphone error'),
                  };
                  this.micErrorListeners.forEach((listener) => {
                    try {
                      listener(errPayload);
                    } catch {
                      // ignore
                    }
                  });
                  continue;
                }

                if (msg.id && this.pending.has(msg.id)) {
                  const req = this.pending.get(msg.id)!;
                  this.pending.delete(msg.id);
                  clearTimeout(req.timer);
                  const { id: _id, trace: _trace, ...rest } = msg;
                  req.resolve(rest as ToolExecutionResult);
                }
              } catch (parseErr) {
                console.warn('[PythonBridge] Non-JSON stdout from daemon:', line);
              }
            }
          });

          child.stderr.on('data', (chunk: Buffer) => {
            const errText = chunk.toString('utf-8').trim();
            if (errText) {
              console.warn('[PythonBridge stderr]', errText);
            }
          });

          child.on('exit', (code) => {
            console.warn(`[PythonBridge] Python daemon exited with code ${code}`);
            this.process = null;
            this.readyPromise = null;
            for (const [id, req] of this.pending.entries()) {
              clearTimeout(req.timer);
              req.resolve({ success: false, error: 'Python automation worker exited unexpectedly.' });
              this.pending.delete(id);
            }
            if (!resolvedReady) {
              resolvedReady = true;
              clearTimeout(startupTimeout);
              resolve(false);
            }
          });

          child.on('error', (err) => {
            this.lastError = err.message;
            this.process = null;
            if (!resolvedReady) {
              resolvedReady = true;
              clearTimeout(startupTimeout);
              resolve(false);
            }
          });
        });
      } finally {
        this.isStarting = false;
      }
    })();

    const started = await this.readyPromise;
    if (!started) {
      this.readyPromise = null;
    }
    return started;
  }

  /**
   * Sends a JSON-RPC action to the persistent Python automation daemon.
   */
  public static async call(
    action: string,
    params: Record<string, any> = {},
    timeoutMs: number = 12000
  ): Promise<ToolExecutionResult | null> {
    const started = await this.ensureStarted();
    if (!started || !this.process || !this.process.stdin.writable) {
      return null;
    }

    const id = `py-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    return new Promise<ToolExecutionResult | null>((resolve) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          resolve({
            success: false,
            error: `Python automation action "${action}" timed out after ${timeoutMs}ms.`,
          });
        }
      }, timeoutMs);

      this.pending.set(id, {
        resolve: (res) => resolve(res),
        timer,
      });

      try {
        const payload = JSON.stringify({ id, action, params }) + '\n';
        this.process!.stdin.write(payload);
      } catch (err: any) {
        clearTimeout(timer);
        this.pending.delete(id);
        this.lastError = err.message;
        resolve(null);
      }
    });
  }

  /**
   * Returns current Python engine status and installed package health.
   */
  public static async getStatus(): Promise<PythonEngineStatus> {
    const started = await this.ensureStarted();
    if (!started) {
      return {
        available: false,
        running: false,
        pythonExecutable: this.pythonExecutable,
        lastError: this.lastError || 'Python 3 not available.',
      };
    }

    const health = await this.call('health', {}, 4000);
    if (health?.success && health.data) {
      this.lastHealth = health.data;
    }

    return {
      available: true,
      running: Boolean(this.process && this.process.exitCode === null),
      pythonExecutable: this.pythonExecutable,
      pythonVersion: this.lastHealth?.pythonVersion,
      packages: this.lastHealth?.packages,
      missingPackages: this.lastHealth?.missingPackages,
      fullUiAutomationReady: this.lastHealth?.fullUiAutomationReady,
      lastError: this.lastError,
    };
  }

  /**
   * Starts native 16kHz PCM microphone capture in the Python daemon.
   */
  public static async startMic(device?: number | string): Promise<ToolExecutionResult> {
    const res = await this.call('start_mic', device !== undefined ? { device } : {}, 8000);
    return (
      res || {
        success: false,
        error: 'Python automation daemon is unavailable to start microphone.',
      }
    );
  }

  /**
   * Stops native microphone capture in the Python daemon.
   */
  public static async stopMic(): Promise<ToolExecutionResult> {
    if (!this.process || this.process.exitCode !== null) {
      return { success: true, message: 'Python microphone already stopped.' };
    }
    const res = await this.call('stop_mic', {}, 5000);
    return res || { success: true, message: 'Python microphone stopped.' };
  }

  /**
   * Lists available hardware audio input devices via Python.
   */
  public static async listAudioDevices(): Promise<ToolExecutionResult> {
    const res = await this.call('list_audio_devices', {}, 6000);
    return (
      res || {
        success: false,
        error: 'Python automation daemon is unavailable to list audio devices.',
      }
    );
  }

  /**
   * Installs Python automation dependencies into python-agent/.venv and restarts daemon.
   */
  public static async setupDependencies(): Promise<ToolExecutionResult> {
    const exe = await this.findWorkingPython();
    if (!exe) {
      return {
        success: false,
        error: 'Python 3 is not installed on this computer. Please install Python 3.10+ from python.org.',
      };
    }

    const isWin = os.platform() === 'win32';
    const venvDir = path.join(PYTHON_AGENT_DIR, '.venv');
    const pipBin = isWin
      ? path.join(venvDir, 'Scripts', 'pip.exe')
      : path.join(venvDir, 'bin', 'pip');

    try {
      if (!fs.existsSync(pipBin)) {
        await new Promise<void>((resolve, reject) => {
          exec(`${exe} -m venv "${venvDir}"`, { cwd: PYTHON_AGENT_DIR, timeout: 60000 }, (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
      }

      const installOut = await new Promise<string>((resolve, reject) => {
        exec(
          `"${pipBin}" install --upgrade pip && "${pipBin}" install -r "${REQUIREMENTS_PATH}"`,
          { cwd: PYTHON_AGENT_DIR, timeout: 180000, maxBuffer: 4 * 1024 * 1024 },
          (err, stdout, stderr) => {
            if (err) reject(new Error(stderr || err.message));
            else resolve(stdout);
          }
        );
      });

      // Restart daemon to pick up newly installed .venv packages
      await this.shutdown();
      const status = await this.getStatus();

      return {
        success: true,
        message: status.fullUiAutomationReady
          ? 'Python automation packages installed and full UI automation is now active!'
          : 'Python dependencies installed cleanly.',
        data: {
          status,
          logTail: installOut.slice(-400),
        },
      };
    } catch (err: any) {
      return {
        success: false,
        error: `Failed to install Python automation dependencies: ${err.message}`,
      };
    }
  }

  /**
   * Cleanly shuts down the Python daemon on app exit.
   */
  public static async shutdown(): Promise<void> {
    if (!this.process) return;
    const proc = this.process;
    this.process = null;
    this.readyPromise = null;
    try {
      if (proc.stdin.writable) {
        proc.stdin.write(JSON.stringify({ id: 'shutdown', action: 'shutdown', params: {} }) + '\n');
      }
      setTimeout(() => {
        try {
          if (!proc.killed) proc.kill();
        } catch {}
      }, 400);
    } catch {
      try {
        proc.kill();
      } catch {}
    }
  }
}
