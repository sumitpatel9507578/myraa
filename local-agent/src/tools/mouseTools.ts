import { exec } from 'node:child_process';
import os from 'node:os';
import { PythonBridge } from '../pythonBridge.ts';
import type { ToolExecutionResult } from '../types.ts';

const IS_WINDOWS = os.platform() === 'win32';

export class MouseTools {
  /**
   * Moves mouse cursor to specific screen coordinates.
   */
  public static async mouseMove(x: number, y: number): Promise<ToolExecutionResult> {
    const targetX = Math.round(Math.max(0, x));
    const targetY = Math.round(Math.max(0, y));

    const pyRes = await PythonBridge.call('mouse_move', { x: targetX, y: targetY });
    if (pyRes?.success) return pyRes;

    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${targetX}, ${targetY})"`;
      } else {
        command = `xdotool mousemove ${targetX} ${targetY} 2>/dev/null || true`;
      }

      console.log(`[MouseTools] Moving mouse to (${targetX}, ${targetY})`);

      exec(command, { timeout: 8000 }, (err) => {
        if (err) {
          return resolve({
            success: false,
            error: `Failed to move mouse cursor: ${err.message}`,
          });
        }

        resolve({
          success: true,
          message: `Moved cursor to (${targetX}, ${targetY}).`,
          data: { x: targetX, y: targetY },
        });
      });
    });
  }

  /**
   * Performs mouse button clicks (supports optional target coordinates).
   */
  public static async mouseClick(
    button: 'left' | 'right' | 'double' = 'left',
    x?: number,
    y?: number
  ): Promise<ToolExecutionResult> {
    const pyRes = await PythonBridge.call('mouse_click', { button, x, y });
    if (pyRes?.success) return pyRes;

    if (x !== undefined && y !== undefined) {
      await this.mouseMove(x, y);
    }

    return new Promise((resolve) => {
      let command = '';

      if (IS_WINDOWS) {
        let flags = '0x02, 0, 0, 0, 0); [MyMouse]::mouse_event(0x04, 0, 0, 0, 0';
        if (button === 'right') {
          flags = '0x08, 0, 0, 0, 0); [MyMouse]::mouse_event(0x10, 0, 0, 0, 0';
        } else if (button === 'double') {
          flags = '0x02, 0, 0, 0, 0); [MyMouse]::mouse_event(0x04, 0, 0, 0, 0); Start-Sleep -Milliseconds 50; [MyMouse]::mouse_event(0x02, 0, 0, 0, 0); [MyMouse]::mouse_event(0x04, 0, 0, 0, 0';
        }

        command = `powershell -NoProfile -Command "$code = '[DllImport(\\"user32.dll\\")] public static extern void mouse_event(int dwFlags, int dx, int dy, int dwData, int dwExtraInfo);'; Add-Type -MemberDefinition $code -Name MyMouse -Namespace MyWin; [MyWin.MyMouse]::mouse_event(${flags});"`;
      } else {
        const btnCode = button === 'right' ? 3 : 1;
        command = button === 'double' ? 'xdotool click --repeat 2 1 2>/dev/null || true' : `xdotool click ${btnCode} 2>/dev/null || true`;
      }

      console.log(`[MouseTools] Clicking mouse: ${button}`);

      exec(command, { timeout: 8000 }, (err) => {
        if (err) {
          return resolve({
            success: false,
            error: `Failed to execute mouse click: ${err.message}`,
          });
        }

        resolve({
          success: true,
          message: `Performed ${button} mouse click.`,
          data: { button },
        });
      });
    });
  }

  public static mouseDoubleClick(x?: number, y?: number): Promise<ToolExecutionResult> {
    return this.mouseClick('double', x, y);
  }

  public static mouseRightClick(x?: number, y?: number): Promise<ToolExecutionResult> {
    return this.mouseClick('right', x, y);
  }

  /**
   * Drags mouse cursor from start coordinates to end coordinates.
   */
  public static async mouseDrag(
    endX: number,
    endY: number,
    startX?: number,
    startY?: number
  ): Promise<ToolExecutionResult> {
    const pyRes = await PythonBridge.call('mouse_drag', { startX, startY, endX, endY });
    if (pyRes) return pyRes;
    return { success: false, error: 'Mouse drag requires Python automation engine.' };
  }

  /**
   * Returns current mouse cursor coordinates.
   */
  public static async getMousePosition(): Promise<ToolExecutionResult> {
    const pyRes = await PythonBridge.call('get_mouse_position');
    if (pyRes) return pyRes;
    return { success: false, error: 'Reading mouse position requires Python automation engine.' };
  }

  /**
   * Scrolls the mouse wheel up or down.
   */
  public static async mouseScroll(direction: 'up' | 'down' = 'down', clicks: number = 3): Promise<ToolExecutionResult> {
    const amount = Math.max(1, Math.min(20, clicks));

    const pyRes = await PythonBridge.call('mouse_scroll', { direction, clicks: amount });
    if (pyRes?.success) return pyRes;

    return new Promise((resolve) => {
      let command = '';

      if (IS_WINDOWS) {
        const wheelDelta = direction === 'up' ? 120 * amount : -120 * amount;
        command = `powershell -NoProfile -Command "$code = '[DllImport(\\"user32.dll\\")] public static extern void mouse_event(int dwFlags, int dx, int dy, int dwData, int dwExtraInfo);'; Add-Type -MemberDefinition $code -Name MyMouse -Namespace MyWin; [MyWin.MyMouse]::mouse_event(0x0800, 0, 0, ${wheelDelta}, 0);"`;
      } else {
        const btn = direction === 'up' ? 4 : 5;
        command = `xdotool click --repeat ${amount} ${btn} 2>/dev/null || true`;
      }

      exec(command, { timeout: 8000 }, (err) => {
        if (err) return resolve({ success: false, error: `Could not scroll: ${err.message}` });
        resolve({
          success: true,
          message: `Scrolled mouse wheel ${direction} (${amount} ticks).`,
          data: { direction, clicks: amount },
        });
      });
    });
  }

  /**
   * Returns current primary display dimensions.
   */
  public static async getScreenSize(): Promise<ToolExecutionResult> {
    const pyRes = await PythonBridge.call('get_screen_size');
    if (pyRes?.success) return pyRes;

    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; $s = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; @{ width = $s.Width; height = $s.Height } | ConvertTo-Json"`;
      } else {
        command = `xdpyinfo 2>/dev/null | grep 'dimensions:' | awk '{print $2}' || echo "1920x1080"`;
      }

      exec(command, { timeout: 8000 }, (err, stdout) => {
        if (err) {
          return resolve({ success: true, message: 'Screen size: 1920x1080 (standard FHD)', data: { width: 1920, height: 1080 } });
        }
        try {
          if (IS_WINDOWS) {
            const parsed = JSON.parse(stdout);
            return resolve({
              success: true,
              message: `Screen dimensions: ${parsed.width}x${parsed.height} pixels.`,
              data: { width: parsed.width, height: parsed.height },
            });
          }
        } catch {}
        resolve({ success: true, message: `Screen size: ${stdout.trim()}` });
      });
    });
  }
}
