import { spawn, exec } from 'node:child_process';
import crypto from 'node:crypto';
import os from 'node:os';
import { CommandGuard } from '../security/commandGuard.ts';
import { PermissionManager } from '../permissions/permissionManager.ts';
import type { ToolExecutionResult, BackgroundProcessInfo } from '../types.ts';

export class ProcessTools {
  private static activeProcesses: Map<string, { info: BackgroundProcessInfo; process: any }> = new Map();

  /**
   * Executes a command synchronously with CommandGuard validation and timeout.
   */
  public static async runCommand(
    command: string,
    workingDir?: string,
    isConfirmed: boolean = false,
    visible: boolean = false
  ): Promise<ToolExecutionResult> {
    if (!command || !command.trim()) {
      return { success: false, error: 'Command must be provided.' };
    }

    // 1. Inspect with CommandGuard
    const guard = CommandGuard.inspectCommand(command);

    if (!guard.allowed) {
      return {
        success: false,
        error: guard.reason || 'Command blocked by security guard.',
      };
    }

    // 2. Check if confirmation is required and not yet confirmed
    if (guard.requiresConfirmation && !isConfirmed) {
      const pending = PermissionManager.createPendingAction(
        'run_command',
        { command, workingDir },
        'CONFIRMATION_REQUIRED',
        guard.confirmationPrompt || `Should I run "${command}"?`
      );

      return {
        success: false,
        requiresConfirmation: true,
        actionId: pending.id,
        confirmationPrompt: pending.confirmationPrompt,
        riskLevel: 'CONFIRMATION_REQUIRED',
        message: pending.confirmationPrompt,
      };
    }

    // 3. Execute command
    return new Promise((resolve) => {
      const cwd = workingDir || os.homedir();
      console.log(`[ProcessTools] Executing guarded command: "${command}" in ${cwd} (visible: ${visible})`);

      // If visible terminal was requested, spawn PowerShell window and resolve immediately
      if (os.platform() === 'win32' && visible) {
        const escaped = command.replace(/"/g, '`"');
        const runCmd = `powershell -NoProfile -Command "Start-Process powershell -ArgumentList @('-NoProfile', '-NoExit', '-Command', 'Set-Location \\"${cwd.replace(/"/g, '`"')}\\"; ${escaped}')"`;
        exec(runCmd, { timeout: 8000 }, (err) => {
          if (err) {
            return resolve({
              success: false,
              error: err.message,
              message: `Failed to open visible terminal: ${err.message}`,
            });
          }
          return resolve({
            success: true,
            message: `Launched command "${command}" in a visible terminal window in ${cwd}.`,
            data: { command, cwd, visible: true },
          });
        });
        return;
      }

      let hasResolved = false;

      // Responsive cutoff: if command takes longer than 4.5s (e.g. flutter create, npm install),
      // respond to Gemini Live that it has started in background, preventing Live session freeze
      const bgTimeout = setTimeout(() => {
        if (!hasResolved) {
          hasResolved = true;
          console.log(`[ProcessTools] Command "${command}" still running after 4.5s, responding as background task.`);
          resolve({
            success: true,
            message: `Command "${command}" started in background and is currently executing in ${cwd}.`,
            data: {
              command,
              cwd,
              status: 'running_background',
            },
          });
        }
      }, 4500);

      exec(
        command,
        {
          cwd,
          timeout: 45000,
          maxBuffer: 2 * 1024 * 1024, // 2MB output buffer
        },
        (err, stdout, stderr) => {
          if (hasResolved) {
            // Already reported to Gemini Live that it was started in background
            return;
          }
          hasResolved = true;
          clearTimeout(bgTimeout);

          const out = (stdout || '').trim();
          const errOut = (stderr || '').trim();

          if (err) {
            const isPermission = /access is denied|requires elevation|administrator|not permitted/i.test(
              err.message + ' ' + errOut
            );
            return resolve({
              success: false,
              error: err.message,
              errorCode: isPermission ? 'PERMISSION_DENIED' : undefined,
              requiresElevation: isPermission,
              message: isPermission
                ? `Command failed with access denied. It requires administrator privileges. Would you like to run it with administrator elevation?`
                : (errOut || err.message),
              data: {
                command,
                stdout: out,
                stderr: errOut,
                exitCode: err.code || 1,
              },
            });
          }

          resolve({
            success: true,
            message: out ? out.slice(0, 300) : `Command "${command}" completed with no output.`,
            data: {
              command,
              stdout: out,
              stderr: errOut,
              exitCode: 0,
            },
          });
        }
      );
    });
  }

  /**
   * Runs an administrator-elevated command via Windows UAC after explicit user confirmation.
   * Never silently bypasses UAC.
   */
  public static async elevateCommand(
    command: string,
    workingDir?: string,
    isConfirmed: boolean = false
  ): Promise<ToolExecutionResult> {
    if (!command || !command.trim()) {
      return { success: false, error: 'Command must be provided.' };
    }

    const guard = CommandGuard.inspectCommand(command);
    if (!guard.allowed) {
      return { success: false, error: guard.reason || 'Command blocked by security guard.' };
    }

    if (!isConfirmed) {
      const pending = PermissionManager.createPendingAction(
        'elevate_command',
        { command, workingDir },
        'CONFIRMATION_REQUIRED',
        `Administrator privileges requested for "${command}". A Windows UAC prompt will appear. Proceed?`
      );
      return {
        success: false,
        requiresConfirmation: true,
        actionId: pending.id,
        confirmationPrompt: pending.confirmationPrompt,
        riskLevel: 'CONFIRMATION_REQUIRED',
        message: pending.confirmationPrompt,
      };
    }

    const cwd = workingDir || os.homedir();
    return new Promise((resolve) => {
      let runCmd = '';
      if (os.platform() === 'win32') {
        const escaped = command.replace(/"/g, '`"');
        runCmd = `powershell -NoProfile -Command "Start-Process powershell -Verb RunAs -ArgumentList @('-NoProfile', '-NoExit', '-Command', 'Set-Location \\"${cwd.replace(/"/g, '`"')}\\"; ${escaped}')"`;
      } else {
        runCmd = `pkexec ${command} 2>/dev/null || sudo ${command}`;
      }

      console.log(`[ProcessTools] Executing elevated command: "${command}" in ${cwd}`);
      exec(runCmd, { timeout: 20000 }, (err) => {
        if (err) {
          return resolve({
            success: false,
            error: `Elevation request was cancelled or failed: ${err.message}`,
            errorCode: 'ELEVATION_FAILED',
          });
        }
        resolve({
          success: true,
          message: `Launched elevated command window for "${command}". Please approve the Windows UAC dialog if prompted.`,
          data: { command, cwd, elevated: true },
        });
      });
    });
  }

  /**
   * Launches a background developer process (e.g. flutter run, npm start).
   */
  public static async startProcess(
    command: string,
    args: string[] = [],
    workingDir?: string
  ): Promise<ToolExecutionResult> {
    const fullCmd = [command, ...args].join(' ');
    const guard = CommandGuard.inspectCommand(fullCmd);

    if (!guard.allowed) {
      return {
        success: false,
        error: guard.reason || 'Process execution blocked by security guard.',
      };
    }

    const processId = `proc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const cwd = workingDir || os.homedir();

    const info: BackgroundProcessInfo = {
      id: processId,
      command,
      args,
      startedAt: Date.now(),
      status: 'running',
      exitCode: null,
      outputBuffer: [],
    };

    try {
      const child = spawn(command, args, {
        cwd,
        shell: true,
        detached: false,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      info.pid = child.pid;

      child.stdout?.on('data', (chunk) => {
        const text = chunk.toString();
        info.outputBuffer.push(text);
        if (info.outputBuffer.length > 100) info.outputBuffer.shift();
      });

      child.stderr?.on('data', (chunk) => {
        const text = chunk.toString();
        info.outputBuffer.push(`[stderr] ${text}`);
        if (info.outputBuffer.length > 100) info.outputBuffer.shift();
      });

      child.on('close', (code) => {
        info.status = code === 0 ? 'completed' : 'failed';
        info.exitCode = code;
        console.log(`[ProcessTools] Background process ${processId} (${command}) closed with code ${code}`);
      });

      child.on('error', (err) => {
        info.status = 'failed';
        info.outputBuffer.push(`[error] ${err.message}`);
      });

      this.activeProcesses.set(processId, { info, process: child });

      return {
        success: true,
        message: `Started background process ${command} (PID: ${child.pid}, ID: ${processId}).`,
        data: {
          processId,
          pid: child.pid,
          command: fullCmd,
        },
      };
    } catch (err: any) {
      return {
        success: false,
        error: `Failed to spawn process: ${err.message}`,
      };
    }
  }

  /**
   * Stops a running background process.
   */
  public static async stopProcess(processId: string): Promise<ToolExecutionResult> {
    const entry = this.activeProcesses.get(processId);
    if (!entry) {
      return { success: false, error: `Process ${processId} not found.` };
    }

    try {
      if (os.platform() === 'win32' && entry.info.pid) {
        exec(`taskkill /PID ${entry.info.pid} /T /F`);
      } else {
        entry.process.kill('SIGTERM');
      }
      entry.info.status = 'terminated';
      this.activeProcesses.delete(processId);

      return {
        success: true,
        message: `Stopped background process ${processId}.`,
        data: { processId },
      };
    } catch (err: any) {
      return { success: false, error: `Failed to terminate process: ${err.message}` };
    }
  }

  /**
   * Gets current status and recent output of a background process.
   */
  public static async getProcessStatus(processId: string): Promise<ToolExecutionResult> {
    const entry = this.activeProcesses.get(processId);
    if (!entry) {
      return { success: false, error: `Process ${processId} not found.` };
    }

    return {
      success: true,
      message: `Process ${processId} is ${entry.info.status}.`,
      data: {
        ...entry.info,
        recentOutput: entry.info.outputBuffer.slice(-10).join(''),
      },
    };
  }

  /**
   * Lists all tracked background processes.
   */
  public static listProcesses(): BackgroundProcessInfo[] {
    return Array.from(this.activeProcesses.values()).map((e) => e.info);
  }
}
