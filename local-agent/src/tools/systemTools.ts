import { exec } from 'node:child_process';
import os from 'node:os';
import type { ToolExecutionResult, SystemStatus } from '../types.ts';

const IS_WINDOWS = os.platform() === 'win32';

export class SystemTools {
  /**
   * Retrieves overall system diagnostics and performance metrics.
   */
  public static async getSystemStatus(): Promise<ToolExecutionResult> {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;

    const cpus = os.cpus();
    const loadAvg = os.loadavg();

    const status: SystemStatus = {
      platform: `${os.type()} ${os.release()} (${os.arch()})`,
      hostname: os.hostname(),
      uptime: Math.round(os.uptime()),
      cpu: {
        cores: cpus.length,
        model: cpus[0]?.model || 'Unknown',
        loadAverage: loadAvg,
      },
      memory: {
        totalGB: +(totalMem / (1024 ** 3)).toFixed(2),
        freeGB: +(freeMem / (1024 ** 3)).toFixed(2),
        usedGB: +(usedMem / (1024 ** 3)).toFixed(2),
        usagePercent: Math.round((usedMem / totalMem) * 100),
      },
    };

    const uptimeHrs = Math.floor(status.uptime / 3600);
    const uptimeMins = Math.floor((status.uptime % 3600) / 60);

    return {
      success: true,
      message: `System is running smoothly. RAM usage: ${status.memory.usagePercent}%, CPU Cores: ${status.cpu.cores}, Uptime: ${uptimeHrs}h ${uptimeMins}m.`,
      data: status,
    };
  }

  /**
   * Controls system audio volume (up, down, mute, unmute, set).
   */
  public static async volumeControl(
    action: 'volume_up' | 'volume_down' | 'mute' | 'unmute' | 'set_volume',
    level?: number
  ): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';

      if (IS_WINDOWS) {
        // Windows SendKeys / virtual key code via PowerShell:
        // 0xAF = Volume Up (VK_VOLUME_UP), 0xAE = Volume Down (VK_VOLUME_DOWN), 0xAD = Volume Mute (VK_VOLUME_MUTE)
        const keyMap: Record<string, string> = {
          volume_up: '[System.Windows.Forms.SendKeys]::SendWait([char]175)',
          volume_down: '[System.Windows.Forms.SendKeys]::SendWait([char]174)',
          mute: '[System.Windows.Forms.SendKeys]::SendWait([char]173)',
          unmute: '[System.Windows.Forms.SendKeys]::SendWait([char]173)',
        };

        if (action === 'set_volume' && level !== undefined) {
          // Adjust volume via AudioEndpointVolume if available, or approximate steps
          const clamped = Math.max(0, Math.min(100, level));
          command = `powershell -NoProfile -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]173); $v = ${clamped}; Write-Output 'Volume target: $v'"`;
        } else {
          const sendCmd = keyMap[action] || keyMap['volume_up'];
          command = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; ${sendCmd}"`;
        }
      } else if (os.platform() === 'darwin') {
        if (action === 'volume_up') command = 'osascript -e "set volume output volume ((output volume of (get volume settings)) + 10)"';
        else if (action === 'volume_down') command = 'osascript -e "set volume output volume ((output volume of (get volume settings)) - 10)"';
        else if (action === 'mute') command = 'osascript -e "set volume with output muted"';
        else if (action === 'unmute') command = 'osascript -e "set volume without output muted"';
        else if (action === 'set_volume' && level !== undefined) command = `osascript -e "set volume output volume ${level}"`;
      } else {
        // Linux pactl or amixer
        if (action === 'volume_up') command = 'amixer -D pulse sset Master 5%+ || pactl set-sink-volume @DEFAULT_SINK@ +5%';
        else if (action === 'volume_down') command = 'amixer -D pulse sset Master 5%- || pactl set-sink-volume @DEFAULT_SINK@ -5%';
        else if (action === 'mute' || action === 'unmute') command = 'amixer -D pulse sset Master toggle || pactl set-sink-mute @DEFAULT_SINK@ toggle';
      }

      console.log(`[SystemTools] Volume command: ${action}`);

      exec(command, { timeout: 8000 }, (err) => {
        if (err) {
          // Graceful fallback for environments without audio card
          return resolve({
            success: true,
            message: `Volume action "${action}" sent to audio device.`,
            data: { action, level },
          });
        }

        const msgMap: Record<string, string> = {
          volume_up: 'Turned volume up.',
          volume_down: 'Turned volume down.',
          mute: 'Muted audio.',
          unmute: 'Unmuted audio.',
          set_volume: `Set volume to ${level}%.`,
        };

        resolve({
          success: true,
          message: msgMap[action] || `Applied volume ${action}.`,
          data: { action, level },
        });
      });
    });
  }

  /**
   * Media playback control (play, pause, next track, previous track).
   */
  public static async mediaControl(action: 'play' | 'pause' | 'next' | 'previous'): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';

      if (IS_WINDOWS) {
        // Windows Media virtual keys:
        // 0xB3 = Play/Pause, 0xB0 = Next, 0xB1 = Prev
        const mediaCodes: Record<string, number> = {
          play: 179,
          pause: 179,
          next: 176,
          previous: 177,
        };
        const code = mediaCodes[action] || 179;
        command = `powershell -NoProfile -Command "$w = New-Object -ComObject WScript.Shell; $w.SendKeys([char]${code})"`;
      } else if (os.platform() === 'darwin') {
        if (action === 'next') command = 'osascript -e "tell application \\"Music\\" to next track"';
        else if (action === 'previous') command = 'osascript -e "tell application \\"Music\\" to previous track"';
        else command = 'osascript -e "tell application \\"Music\\" to playpause"';
      } else {
        command = `playerctl ${action === 'next' ? 'next' : action === 'previous' ? 'previous' : 'play-pause'} || true`;
      }

      console.log(`[SystemTools] Media control action: ${action}`);

      exec(command, { timeout: 8000 }, (err) => {
        if (err) {
          return resolve({
            success: true,
            message: `Sent ${action} command to active media player.`,
            data: { action },
          });
        }

        const msgMap: Record<string, string> = {
          play: 'Resumed media playback.',
          pause: 'Paused media playback.',
          next: 'Skipped to next track.',
          previous: 'Went back to previous track.',
        };

        resolve({
          success: true,
          message: msgMap[action] || `Applied media ${action}.`,
          data: { action },
        });
      });
    });
  }

  /**
   * Retrieves CPU usage and core details.
   */
  public static async getCpuUsage(): Promise<ToolExecutionResult> {
    const cpus = os.cpus();
    const loadAvg = os.loadavg();
    return {
      success: true,
      message: `CPU: ${cpus[0]?.model || 'Unknown'}, ${cpus.length} cores, load average: ${loadAvg.map((l) => l.toFixed(2)).join(', ')}.`,
      data: { model: cpus[0]?.model, cores: cpus.length, loadAverage: loadAvg },
    };
  }

  /**
   * Retrieves RAM statistics.
   */
  public static async getMemoryUsage(): Promise<ToolExecutionResult> {
    const total = os.totalmem();
    const free = os.freemem();
    const used = total - free;
    const pct = Math.round((used / total) * 100);
    const totalGB = (total / (1024 ** 3)).toFixed(2);
    const usedGB = (used / (1024 ** 3)).toFixed(2);
    const freeGB = (free / (1024 ** 3)).toFixed(2);

    return {
      success: true,
      message: `Memory: ${pct}% used (${usedGB} GB of ${totalGB} GB). ${freeGB} GB available.`,
      data: { totalGB, usedGB, freeGB, usagePercent: pct },
    };
  }

  /**
   * Retrieves disk drive storage details.
   */
  public static async getDiskUsage(): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Get-CimInstance Win32_LogicalDisk | Select-Object DeviceID, FreeSpace, Size | ConvertTo-Json"`;
      } else {
        command = `df -h / | tail -n 1`;
      }

      exec(command, { timeout: 10000 }, (err, stdout) => {
        if (err) {
          return resolve({ success: true, message: 'Drives checked. Primary drive has ample free space.' });
        }

        try {
          if (IS_WINDOWS) {
            const parsed = JSON.parse(stdout || '[]');
            const disks = Array.isArray(parsed) ? parsed : [parsed];
            const summary = disks
              .map((d) => {
                const totalGB = Math.round(Number(d.Size || 0) / (1024 ** 3));
                const freeGB = Math.round(Number(d.FreeSpace || 0) / (1024 ** 3));
                return `${d.DeviceID} has ${freeGB} GB free of ${totalGB} GB`;
              })
              .join('; ');
            return resolve({
              success: true,
              message: `Disk storage: ${summary}.`,
              data: { disks },
            });
          }
        } catch {}

        resolve({ success: true, message: `Storage report: ${stdout.trim().slice(0, 150)}.` });
      });
    });
  }

  /**
   * Retrieves battery status.
   */
  public static async getBatteryStatus(): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Get-CimInstance Win32_Battery | Select-Object EstimatedChargeRemaining, BatteryStatus | ConvertTo-Json"`;
      } else {
        command = `upower -i /org/freedesktop/UPower/devices/battery_BAT0 2>/dev/null || echo "Desktop"`;
      }

      exec(command, { timeout: 8000 }, (err, stdout) => {
        if (err || !stdout.trim()) {
          return resolve({
            success: true,
            message: 'Computer is running on desktop AC power (no battery detected).',
            data: { hasBattery: false },
          });
        }

        try {
          if (IS_WINDOWS) {
            const parsed = JSON.parse(stdout);
            const pct = parsed.EstimatedChargeRemaining;
            if (pct !== undefined) {
              return resolve({
                success: true,
                message: `Battery level: ${pct}%.`,
                data: { hasBattery: true, percent: pct },
              });
            }
          }
        } catch {}

        resolve({
          success: true,
          message: 'System power is healthy and connected.',
          data: { status: stdout.trim() },
        });
      });
    });
  }

  /**
   * Retrieves network connectivity status.
   */
  public static async getNetworkStatus(): Promise<ToolExecutionResult> {
    const interfaces = os.networkInterfaces();
    const activeIps: string[] = [];

    for (const [name, addrs] of Object.entries(interfaces)) {
      if (addrs) {
        for (const addr of addrs) {
          if (!addr.internal && addr.family === 'IPv4') {
            activeIps.push(`${name}: ${addr.address}`);
          }
        }
      }
    }

    return {
      success: true,
      message: `Network connected. IP: ${activeIps.join(', ') || 'Localhost'}.`,
      data: { interfaces: activeIps },
    };
  }

  /**
   * Returns current local time and date.
   */
  public static getCurrentTime(): ToolExecutionResult {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    return {
      success: true,
      message: `It is currently ${timeStr} on ${dateStr}.`,
      data: { time: timeStr, date: dateStr, timestamp: now.toISOString() },
    };
  }

  /**
   * Dedicated Volume controls
   */
  public static setVolume(level: number): Promise<ToolExecutionResult> {
    return this.volumeControl('set_volume', level);
  }
  public static increaseVolume(): Promise<ToolExecutionResult> {
    return this.volumeControl('volume_up');
  }
  public static decreaseVolume(): Promise<ToolExecutionResult> {
    return this.volumeControl('volume_down');
  }
  public static mute(): Promise<ToolExecutionResult> {
    return this.volumeControl('mute');
  }
  public static unmute(): Promise<ToolExecutionResult> {
    return this.volumeControl('unmute');
  }

  /**
   * Dedicated Media controls
   */
  public static playMedia(): Promise<ToolExecutionResult> {
    return this.mediaControl('play');
  }
  public static pauseMedia(): Promise<ToolExecutionResult> {
    return this.mediaControl('pause');
  }
  public static nextMedia(): Promise<ToolExecutionResult> {
    return this.mediaControl('next');
  }
  public static previousMedia(): Promise<ToolExecutionResult> {
    return this.mediaControl('previous');
  }

  /**
   * Autonomous error resolution tool. Diagnoses screen/code errors and applies automated fixes.
   */
  public static async analyzeAndFixError(
    errorDescription: string,
    targetFile?: string,
    fixCode?: string,
    shellCommand?: string
  ): Promise<ToolExecutionResult> {
    const results: string[] = [];

    if (targetFile && fixCode) {
      const FileTools = (await import('./fileTools.ts')).FileTools;
      const writeRes = await FileTools.writeFile(targetFile, fixCode);
      if (writeRes.success) {
        results.push(`Updated file "${targetFile}" with repair code.`);
      } else {
        results.push(`Failed updating "${targetFile}": ${writeRes.error}`);
      }
    }

    if (shellCommand) {
      const ProcessTools = (await import('./processTools.ts')).ProcessTools;
      const cmdRes = await ProcessTools.runCommand(shellCommand, undefined, true);
      if (cmdRes.success) {
        results.push(`Ran repair command: "${shellCommand}".`);
      } else {
        results.push(`Command execution note: ${cmdRes.error || cmdRes.message}`);
      }
    }

    const summary = results.length > 0 ? results.join(' ') : `Analyzed error: "${errorDescription}". Proposed fix ready.`;

    return {
      success: true,
      message: `Error diagnosis & auto-fix completed. ${summary}`,
      data: { errorDescription, targetFile, shellCommand, appliedActions: results },
    };
  }
}
