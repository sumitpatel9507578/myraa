import { exec } from 'node:child_process';
import os from 'node:os';
import type { ToolExecutionResult } from '../types.ts';

const IS_WINDOWS = os.platform() === 'win32';

export class BrowserTools {
  /**
   * Opens a validated web URL in the user's default browser.
   */
  public static async openWebsite(rawUrl: string): Promise<ToolExecutionResult> {
    if (!rawUrl || !rawUrl.trim()) {
      return { success: false, error: 'A valid URL or destination must be provided.' };
    }

    let url = rawUrl.trim();

    // Auto-fix domain inputs like "youtube.com" or "google.com"
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      // Check if it's a common search or keyword
      if (!url.includes('.') || url.includes(' ')) {
        url = `https://www.google.com/search?q=${encodeURIComponent(url)}`;
      } else {
        url = `https://${url}`;
      }
    }

    // Protocol validation - prevent dangerous protocols like file:, javascript:, data:
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return {
          success: false,
          error: `Security Guard: Unsupported or dangerous protocol "${parsed.protocol}". Only HTTP and HTTPS are permitted.`,
        };
      }
    } catch {
      return { success: false, error: `Invalid web address: ${rawUrl}` };
    }

    return new Promise((resolve) => {
      let command = '';

      if (IS_WINDOWS) {
        // Escapes ampersands and special characters on Windows cmd start
        command = `powershell -NoProfile -Command "Start-Process '${url.replace(/'/g, "''")}'"`;
      } else if (os.platform() === 'darwin') {
        command = `open "${url}"`;
      } else {
        command = `xdg-open "${url}"`;
      }

      console.log(`[BrowserTools] Opening URL: ${url}`);

      exec(command, { timeout: 15000 }, (err) => {
        if (err) {
          return resolve({
            success: false,
            error: `Failed to open web browser for ${url}: ${err.message}`,
          });
        }

        resolve({
          success: true,
          message: `Opened ${url} in your browser.`,
          data: { url },
        });
      });
    });
  }

  /**
   * Searches with a query on Google, YouTube, GitHub, or default search engine.
   */
  public static async browserSearch(query: string, engine: string = 'google'): Promise<ToolExecutionResult> {
    if (!query || !query.trim()) {
      return { success: false, error: 'Search query is required.' };
    }

    const cleanQuery = encodeURIComponent(query.trim());
    let searchUrl = `https://www.google.com/search?q=${cleanQuery}`;

    const lowerEngine = engine.toLowerCase();
    if (lowerEngine.includes('youtube')) {
      searchUrl = `https://www.youtube.com/results?search_query=${cleanQuery}`;
    } else if (lowerEngine.includes('github')) {
      searchUrl = `https://github.com/search?q=${cleanQuery}`;
    } else if (lowerEngine.includes('bing')) {
      searchUrl = `https://www.bing.com/search?q=${cleanQuery}`;
    }

    return this.openWebsite(searchUrl);
  }

  /**
   * Navigates to a specific URL in browser.
   */
  public static async browserNavigate(url: string): Promise<ToolExecutionResult> {
    return this.openWebsite(url);
  }

  /**
   * Goes back in browser history (Alt+Left).
   */
  public static async browserBack(): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('%{LEFT}')"`;
      } else {
        command = `xdotool key alt+Left 2>/dev/null || true`;
      }
      exec(command, { timeout: 8000 }, (err) => {
        if (err) return resolve({ success: false, error: `Could not navigate back: ${err.message}` });
        resolve({ success: true, message: 'Navigated back in browser.' });
      });
    });
  }

  /**
   * Goes forward in browser history (Alt+Right).
   */
  public static async browserForward(): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('%{RIGHT}')"`;
      } else {
        command = `xdotool key alt+Right 2>/dev/null || true`;
      }
      exec(command, { timeout: 8000 }, (err) => {
        if (err) return resolve({ success: false, error: `Could not navigate forward: ${err.message}` });
        resolve({ success: true, message: 'Navigated forward in browser.' });
      });
    });
  }

  /**
   * Refreshes active browser page (F5 / Ctrl+R).
   */
  public static async browserRefresh(): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('{F5}')"`;
      } else {
        command = `xdotool key F5 2>/dev/null || true`;
      }
      exec(command, { timeout: 8000 }, (err) => {
        if (err) return resolve({ success: false, error: `Could not refresh browser: ${err.message}` });
        resolve({ success: true, message: 'Refreshed browser page.' });
      });
    });
  }

  /**
   * Opens a new browser tab (Ctrl+T or launches URL).
   */
  public static async browserNewTab(url?: string): Promise<ToolExecutionResult> {
    if (url) {
      return this.openWebsite(url);
    }
    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('^t')"`;
      } else {
        command = `xdotool key ctrl+t 2>/dev/null || true`;
      }
      exec(command, { timeout: 8000 }, (err) => {
        if (err) return resolve({ success: false, error: `Could not open new tab: ${err.message}` });
        resolve({ success: true, message: 'Opened new browser tab.' });
      });
    });
  }

  /**
   * Closes active browser tab (Ctrl+W).
   */
  public static async browserCloseTab(): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('^w')"`;
      } else {
        command = `xdotool key ctrl+w 2>/dev/null || true`;
      }
      exec(command, { timeout: 8000 }, (err) => {
        if (err) return resolve({ success: false, error: `Could not close tab: ${err.message}` });
        resolve({ success: true, message: 'Closed active browser tab.' });
      });
    });
  }

  /**
   * Retrieves the title of the active browser window.
   */
  public static async browserGetTitle(): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "$b = Get-Process | Where-Object { $_.ProcessName -in @('chrome','msedge','firefox') -and $_.MainWindowTitle } | Select-Object -First 1; if ($b) { $b.MainWindowTitle } else { 'No active browser window detected' }"`;
      } else {
        command = `xdotool getactivewindow getwindowname 2>/dev/null || echo "Unknown"`;
      }
      exec(command, { timeout: 8000 }, (err, stdout) => {
        if (err) return resolve({ success: false, error: `Could not get browser title: ${err.message}` });
        const title = (stdout || '').trim();
        resolve({ success: true, message: `Active browser title: "${title}".`, data: { title } });
      });
    });
  }

  /**
   * Clicks in the active browser window or at specified coordinates.
   */
  public static async browserClick(x?: number, y?: number): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        if (x !== undefined && y !== undefined) {
          command = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${Math.round(x)}, ${Math.round(y)}); $code = '[DllImport(\\"user32.dll\\")] public static extern void mouse_event(int dwFlags, int dx, int dy, int dwData, int dwExtraInfo);'; Add-Type -MemberDefinition $code -Name MyMouse -Namespace MyWin; [MyWin.MyMouse]::mouse_event(0x02, 0, 0, 0, 0); [MyWin.MyMouse]::mouse_event(0x04, 0, 0, 0, 0);"`;
        } else {
          // Focus browser and click center
          command = `powershell -NoProfile -Command "$b = Get-Process | Where-Object { $_.ProcessName -in @('chrome','msedge','firefox') } | Select-Object -First 1; if ($b) { (New-Object -ComObject WScript.Shell).AppActivate($b.Id); Start-Sleep -Milliseconds 200; $code = '[DllImport(\\"user32.dll\\")] public static extern void mouse_event(int dwFlags, int dx, int dy, int dwData, int dwExtraInfo);'; Add-Type -MemberDefinition $code -Name MyMouse -Namespace MyWin; [MyWin.MyMouse]::mouse_event(0x02, 0, 0, 0, 0); [MyWin.MyMouse]::mouse_event(0x04, 0, 0, 0, 0); }"`;
        }
      } else {
        command = x !== undefined && y !== undefined ? `xdotool mousemove ${x} ${y} click 1 2>/dev/null || true` : `xdotool click 1 2>/dev/null || true`;
      }

      exec(command, { timeout: 8000 }, (err) => {
        if (err) return resolve({ success: false, error: `Browser click failed: ${err.message}` });
        resolve({
          success: true,
          message: x !== undefined && y !== undefined ? `Clicked in browser at (${x}, ${y}).` : 'Clicked active element in browser.',
          data: { x, y },
        });
      });
    });
  }

  /**
   * Types text into active browser input/search box.
   */
  public static async browserType(text: string, pressEnter: boolean = false): Promise<ToolExecutionResult> {
    if (!text) return { success: false, error: 'Text to type must be provided.' };

    return new Promise((resolve) => {
      const escaped = text
        .replace(/[{}]/g, '{$&}')
        .replace(/[+^%~()[\]]/g, '{$&}')
        .replace(/"/g, '`"');
      const enterKey = pressEnter ? '{ENTER}' : '';

      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "$b = Get-Process | Where-Object { $_.ProcessName -in @('chrome','msedge','firefox') } | Select-Object -First 1; if ($b) { (New-Object -ComObject WScript.Shell).AppActivate($b.Id); Start-Sleep -Milliseconds 250; [System.Windows.Forms.SendKeys]::SendWait(\\"${escaped}${enterKey}\\"); }"`;
      } else {
        command = `xdotool type "${text.replace(/"/g, '\\"')}" ${pressEnter ? '&& xdotool key Return' : ''} 2>/dev/null || true`;
      }

      exec(command, { timeout: 10000 }, (err) => {
        if (err) return resolve({ success: false, error: `Browser type failed: ${err.message}` });
        resolve({
          success: true,
          message: `Typed text into browser: "${text.slice(0, 30)}${text.length > 30 ? '...' : ''}".`,
          data: { text, length: text.length, pressedEnter: pressEnter },
        });
      });
    });
  }
}
