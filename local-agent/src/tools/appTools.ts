import { exec } from 'node:child_process';
import os from 'node:os';
import { PythonBridge } from '../pythonBridge.ts';
import type { ToolExecutionResult } from '../types.ts';

const IS_WINDOWS = os.platform() === 'win32';

// Known applications resolution map (canonical name -> Windows executable / command)
const KNOWN_APPS: Record<string, { win: string; mac?: string; linux?: string }> = {
  chrome: { win: 'chrome', mac: 'Google Chrome', linux: 'google-chrome' },
  'google chrome': { win: 'chrome', mac: 'Google Chrome', linux: 'google-chrome' },
  edge: { win: 'msedge', mac: 'Microsoft Edge', linux: 'microsoft-edge' },
  'microsoft edge': { win: 'msedge', mac: 'Microsoft Edge', linux: 'microsoft-edge' },
  code: { win: 'code', mac: 'Visual Studio Code', linux: 'code' },
  vscode: { win: 'code', mac: 'Visual Studio Code', linux: 'code' },
  'vs code': { win: 'code', mac: 'Visual Studio Code', linux: 'code' },
  'visual studio code': { win: 'code', mac: 'Visual Studio Code', linux: 'code' },
  'android studio': { win: 'studio64', mac: 'Android Studio', linux: 'android-studio' },
  notepad: { win: 'notepad', mac: 'TextEdit', linux: 'gedit' },
  calculator: { win: 'calc', mac: 'Calculator', linux: 'gnome-calculator' },
  calc: { win: 'calc', mac: 'Calculator', linux: 'gnome-calculator' },
  explorer: { win: 'explorer', mac: 'Finder', linux: 'nautilus' },
  'file explorer': { win: 'explorer', mac: 'Finder', linux: 'nautilus' },
  powershell: { win: 'powershell', mac: 'pwsh', linux: 'pwsh' },
  cmd: { win: 'cmd', mac: 'Terminal', linux: 'bash' },
  'command prompt': { win: 'cmd', mac: 'Terminal', linux: 'bash' },
  terminal: { win: 'wt', mac: 'Terminal', linux: 'gnome-terminal' },
  spotify: { win: 'spotify', mac: 'Spotify', linux: 'spotify' },
  discord: { win: 'discord', mac: 'Discord', linux: 'discord' },
  whatsapp: { win: 'whatsapp', mac: 'WhatsApp', linux: 'whatsapp' },
};

export class AppTools {
  /**
   * Checks if Android Studio (studio64.exe or Android Studio window) is currently running.
   */
  public static async isAndroidStudioRunning(): Promise<boolean> {
    if (!IS_WINDOWS) return false;
    return new Promise((resolve) => {
      const cmd = `powershell -NoProfile -Command "if ((Get-Process -Name 'studio64','studio' -ErrorAction SilentlyContinue) -or (Get-Process | Where-Object { $_.MainWindowTitle -like '*Android Studio*' })) { 'true' } else { 'false' }"`;
      exec(cmd, { timeout: 4000 }, (err, stdout) => {
        if (err || !stdout) return resolve(false);
        resolve(stdout.trim().toLowerCase().includes('true'));
      });
    });
  }

  /**
   * Resolves and launches an application safely. Prevents duplicate instances of Android Studio.
   */
  public static async openApp(appName: string): Promise<ToolExecutionResult> {
    if (!appName || !appName.trim()) {
      return { success: false, error: 'Application name must be provided.' };
    }

    const cleanName = appName.trim().toLowerCase();

    // Check single-instance protection for Android Studio
    const isStudio = cleanName.includes('studio') || cleanName.includes('android studio');
    if (isStudio) {
      const isRunning = await AppTools.isAndroidStudioRunning();
      if (isRunning) {
        console.log(`[AppTools] Android Studio is already running. Focusing existing window.`);
        await AppTools.focusWindow('Android Studio');
        return {
          success: true,
          message: 'Android Studio is already open. Focused the existing window instead of launching a new instance.',
          data: { app: appName, action: 'focused_existing' },
        };
      }
    }

    const appEntry = KNOWN_APPS[cleanName];
    let launchTarget = appEntry?.win || cleanName;

    // Sanitize launch target to prevent injection
    if (!/^[a-zA-Z0-9_\-\.\s]+$/.test(launchTarget)) {
      return { success: false, error: `Invalid application name format: ${appName}` };
    }

    return new Promise((resolve) => {
      let command = '';

      if (IS_WINDOWS) {
        // Use PowerShell Start-Process for robust window creation
        command = `powershell -NoProfile -Command "Start-Process '${launchTarget}'"`;
      } else if (os.platform() === 'darwin') {
        const macTarget = appEntry?.mac || launchTarget;
        command = `open -a "${macTarget}"`;
      } else {
        const linuxTarget = appEntry?.linux || launchTarget;
        command = `gtk-launch "${linuxTarget}" || xdg-open "${linuxTarget}" || ${linuxTarget} &`;
      }

      console.log(`[AppTools] Launching app "${appName}" via command: ${command}`);

      exec(command, { timeout: 15000 }, async (err) => {
        if (err) {
          console.warn(`[AppTools] Standard launch encountered note for "${appName}":`, err.message);
          // Try Windows fallback 1: start <app>
          if (IS_WINDOWS) {
            exec(`start "" "${launchTarget}"`, async (fallbackErr) => {
              if (fallbackErr) {
                // Try Windows fallback 2: deep Start Menu search for .lnk or .exe shortcut
                const searchRes = await AppTools.searchInstalledApps(cleanName);
                const items = searchRes.data?.items;
                if (Array.isArray(items) && items.length > 0 && items[0].path) {
                  const shortcutPath = items[0].path;
                  console.log(`[AppTools] Found installed app shortcut at "${shortcutPath}". Launching...`);
                  exec(`powershell -NoProfile -Command "Start-Process '${shortcutPath.replace(/'/g, "''")}'"`, (lnkErr) => {
                    if (lnkErr) {
                      return resolve({
                        success: false,
                        error: `Could not launch ${appName}: ${lnkErr.message}`,
                      });
                    }
                    return resolve({
                      success: true,
                      message: `Opened ${items[0].name || appName} successfully from Start Menu.`,
                      data: { app: appName, path: shortcutPath },
                    });
                  });
                  return;
                }

                return resolve({
                  success: false,
                  error: `Could not launch ${appName}. Please ensure it is installed and available in your Start Menu or system PATH.`,
                });
              }
              resolve({
                success: true,
                message: `Opened ${appName} successfully.`,
                data: { app: appName },
              });
            });
            return;
          }
          return resolve({
            success: false,
            error: `Could not launch ${appName}: ${err.message}`,
          });
        }

        resolve({
          success: true,
          message: `Opened ${appName} successfully.`,
          data: { app: appName },
        });
      });
    });
  }

  /**
   * Deep searches Windows Start Menu shortcuts and Program Files for any installed app by name.
   */
  public static async searchInstalledApps(query: string): Promise<ToolExecutionResult> {
    if (!query || !query.trim()) {
      return { success: false, error: 'Application search query must be provided.' };
    }

    const cleanQuery = query.trim().toLowerCase();
    if (!IS_WINDOWS) {
      return { success: false, error: 'App search across Start Menu is supported on Windows.' };
    }

    return new Promise((resolve) => {
      const psScript = `
$query = '${cleanQuery.replace(/'/g, "''")}';
$paths = @(
  "$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs",
  "$env:AppData\\Microsoft\\Windows\\Start Menu\\Programs",
  "$env:LocalAppData\\Programs"
);
$results = @();
foreach ($p in $paths) {
  if (Test-Path $p) {
    Get-ChildItem -Path $p -Recurse -Include *.lnk,*.exe -ErrorAction SilentlyContinue | Where-Object { $_.BaseName -like "*$query*" } | Select-Object -First 10 | ForEach-Object {
      $results += @{ name = $_.BaseName; path = $_.FullName; extension = $_.Extension }
    }
  }
}
$results | ConvertTo-Json -Compress
`.replace(/\r?\n/g, ' ');

      exec(`powershell -NoProfile -Command "${psScript}"`, { timeout: 8000 }, (err, stdout) => {
        if (err || !stdout) {
          return resolve({
            success: true,
            message: `No installed apps matching "${query}" were found in Start Menu.`,
            data: { query, items: [], count: 0 },
          });
        }
        try {
          const parsed = JSON.parse(stdout || '[]');
          const items = Array.isArray(parsed) ? parsed : [parsed];
          resolve({
            success: true,
            message: `Found ${items.length} matching app(s) for "${query}".`,
            data: { query, items, count: items.length },
          });
        } catch {
          resolve({ success: true, message: `Searched apps matching "${query}".`, data: { raw: stdout } });
        }
      });
    });
  }

  /**
   * Closes or terminates an application process cleanly.
   */
  public static async closeApp(appName: string, force: boolean = false): Promise<ToolExecutionResult> {
    if (!appName || !appName.trim()) {
      return { success: false, error: 'Application name must be provided.' };
    }

    const cleanName = appName.trim().toLowerCase();

    // Prevent terminating core operating system processes
    const PROTECTED_PROCESSES = ['explorer', 'system', 'csrss', 'lsass', 'winlogon', 'svchost', 'smss', 'services'];
    if (PROTECTED_PROCESSES.includes(cleanName)) {
      return {
        success: false,
        error: `Security Guard: Closing critical system process "${appName}" is blocked.`,
      };
    }

    const appEntry = KNOWN_APPS[cleanName];
    let procName = appEntry?.win || cleanName;
    procName = procName.replace(/\.exe$/i, '');

    return new Promise((resolve) => {
      let command = '';

      if (IS_WINDOWS) {
        const flag = force ? '/F' : '';
        command = `taskkill /IM "${procName}.exe" ${flag} /T`;
      } else {
        const flag = force ? '-9' : '-15';
        command = `pkill ${flag} -i "${procName}"`;
      }

      console.log(`[AppTools] Closing app "${appName}" via command: ${command}`);

      exec(command, { timeout: 10000 }, (err) => {
        if (err) {
          // If taskkill reports process not found, return helpful message
          if (err.message.includes('not found') || err.message.includes('No such process')) {
            return resolve({
              success: false,
              error: `No running instance of ${appName} was found on your computer.`,
            });
          }
          return resolve({
            success: false,
            error: `Could not close ${appName}: ${err.message}`,
          });
        }

        resolve({
          success: true,
          message: `Closed ${appName} successfully.`,
          data: { app: appName },
        });
      });
    });
  }

  /**
   * Lists visible running desktop applications.
   */
  public static async listRunningApps(): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Get-Process | Where-Object { $_.MainWindowTitle } | Select-Object -Property ProcessName, MainWindowTitle, Id | ConvertTo-Json"`;
      } else {
        command = `ps -eo comm,pid | head -n 30`;
      }

      exec(command, { timeout: 10000 }, (err, stdout) => {
        if (err) {
          return resolve({ success: false, error: `Could not list running apps: ${err.message}` });
        }

        try {
          let apps: any[] = [];
          if (IS_WINDOWS) {
            const parsed = JSON.parse(stdout || '[]');
            apps = Array.isArray(parsed) ? parsed : [parsed];
          } else {
            apps = stdout
              .trim()
              .split('\n')
              .map((line) => {
                const parts = line.trim().split(/\s+/);
                return { ProcessName: parts[0], Id: parts[1] };
              });
          }

          const formatted = apps.map((a) => a.MainWindowTitle || a.ProcessName).filter(Boolean);
          resolve({
            success: true,
            message: `Currently running apps: ${formatted.slice(0, 10).join(', ')}${formatted.length > 10 ? ` and ${formatted.length - 10} more` : ''}.`,
            data: { apps, count: apps.length },
          });
        } catch {
          resolve({
            success: true,
            message: stdout.trim().slice(0, 300),
            data: { raw: stdout },
          });
        }
      });
    });
  }

  /**
   * Lists open desktop windows.
   */
  public static async listWindows(): Promise<ToolExecutionResult> {
    const pyRes = await PythonBridge.call('list_windows');
    if (pyRes?.success) return pyRes;
    return this.listRunningApps();
  }

  /**
   * Brings target window or application to the foreground.
   */
  public static async focusWindow(targetName: string): Promise<ToolExecutionResult> {
    if (!targetName) return { success: false, error: 'Target application or window name is required.' };

    const pyRes = await PythonBridge.call('focus_window', { target: targetName });
    if (pyRes?.success) return pyRes;

    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "$app = Get-Process | Where-Object { $_.ProcessName -like '*${targetName}*' -or $_.MainWindowTitle -like '*${targetName}*' } | Select-Object -First 1; if ($app) { (New-Object -ComObject WScript.Shell).AppActivate($app.Id) } else { Write-Error 'Window not found' }"`;
      } else {
        command = `wmctrl -a "${targetName}" 2>/dev/null || true`;
      }

      exec(command, { timeout: 10000 }, (err) => {
        if (err) {
          return resolve({ success: false, error: `Could not focus window "${targetName}": ${err.message}` });
        }
        resolve({
          success: true,
          message: `Focused window "${targetName}".`,
          data: { target: targetName },
        });
      });
    });
  }

  /**
   * Minimizes target or active window.
   */
  public static async minimizeWindow(targetName?: string): Promise<ToolExecutionResult> {
    const pyRes = await PythonBridge.call('minimize_window', { target: targetName || '' });
    if (pyRes?.success) return pyRes;

    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        if (targetName) {
          command = `powershell -NoProfile -Command "$code = '[DllImport(\\"user32.dll\\")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);'; Add-Type -MemberDefinition $code -Name WinUtil -Namespace MyWin; $proc = Get-Process | Where-Object { $_.ProcessName -like '*${targetName}*' -or $_.MainWindowTitle -like '*${targetName}*' } | Select-Object -First 1; if ($proc) { [MyWin.WinUtil]::ShowWindow($proc.MainWindowHandle, 2) }"`;
        } else {
          // Win+Down or Win+M shortcut
          command = `powershell -NoProfile -Command "(New-Object -ComObject Shell.Application).MinimizeAll()"`;
        }
      } else {
        command = `xdotool key super+d 2>/dev/null || true`;
      }

      exec(command, { timeout: 10000 }, (err) => {
        if (err) return resolve({ success: false, error: `Could not minimize window: ${err.message}` });
        resolve({
          success: true,
          message: targetName ? `Minimized "${targetName}".` : 'Minimized windows.',
        });
      });
    });
  }

  /**
   * Maximizes target window.
   */
  public static async maximizeWindow(targetName?: string): Promise<ToolExecutionResult> {
    const pyRes = await PythonBridge.call('maximize_window', { target: targetName || '' });
    if (pyRes?.success) return pyRes;

    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "$code = '[DllImport(\\"user32.dll\\")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);'; Add-Type -MemberDefinition $code -Name WinUtil -Namespace MyWin; $proc = Get-Process | Where-Object { $_.ProcessName -like '*${targetName || 'chrome'}*' -or $_.MainWindowTitle -like '*${targetName || ''}*' } | Select-Object -First 1; if ($proc) { [MyWin.WinUtil]::ShowWindow($proc.MainWindowHandle, 3) }"`;
      } else {
        command = `xdotool key super+Up 2>/dev/null || true`;
      }

      exec(command, { timeout: 10000 }, (err) => {
        if (err) return resolve({ success: false, error: `Could not maximize window: ${err.message}` });
        resolve({
          success: true,
          message: targetName ? `Maximized "${targetName}".` : 'Maximized window.',
        });
      });
    });
  }

  /**
   * Closes specific window cleanly.
   */
  public static async closeWindow(targetName?: string): Promise<ToolExecutionResult> {
    if (targetName) {
      return this.closeApp(targetName);
    }
    // Closes active window using Alt+F4
    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('%{F4}')"`;
      } else {
        command = `xdotool key alt+F4 2>/dev/null || true`;
      }

      exec(command, { timeout: 10000 }, (err) => {
        if (err) return resolve({ success: false, error: `Could not close window: ${err.message}` });
        resolve({ success: true, message: 'Closed active window.' });
      });
    });
  }

  /**
   * Locates a development project by name and opens it in VS Code or Android Studio.
   */
  public static async openProject(projectName: string, editor: string = 'code'): Promise<ToolExecutionResult> {
    if (!projectName || !projectName.trim()) {
      return { success: false, error: 'Project name must be provided.' };
    }

    const cleanProject = projectName.trim();
    const fs = await import('node:fs');
    const path = await import('node:path');
    const home = os.homedir();

    const activeDrives = ['C:\\', 'D:\\', 'E:\\', 'F:\\'].filter((drive) => fs.existsSync(drive));
    const candidateRoots = Array.from(
      new Set([
        path.join(home, 'Projects'),
        path.join(home, 'Development'),
        path.join(home, 'Workspace'),
        path.join(home, 'src'),
        path.join(home, 'AndroidStudioProjects'),
        path.join(home, 'Documents'),
        path.join(home, 'Downloads'),
        path.join(home, 'Desktop'),
        home,
        ...activeDrives,
      ])
    );

    let foundPath: string | null = null;

    for (const root of candidateRoots) {
      if (!fs.existsSync(root)) continue;
      const direct = path.join(root, cleanProject);
      if (fs.existsSync(direct) && fs.statSync(direct).isDirectory()) {
        foundPath = direct;
        break;
      }
      // Case-insensitive search inside root
      try {
        const list = fs.readdirSync(root, { withFileTypes: true });
        for (const item of list) {
          if (item.isDirectory() && item.name.toLowerCase() === cleanProject.toLowerCase()) {
            foundPath = path.join(root, item.name);
            break;
          }
        }
      } catch {}
      if (foundPath) break;
    }

    if (!foundPath) {
      // Fallback: look inside Downloads and Projects one level deeper
      for (const root of [path.join(home, 'Downloads'), path.join(home, 'Projects'), path.join(home, 'Documents')]) {
        if (!fs.existsSync(root)) continue;
        try {
          const subdirs = fs.readdirSync(root, { withFileTypes: true });
          for (const s of subdirs) {
            if (s.isDirectory() && s.name.toLowerCase().includes(cleanProject.toLowerCase())) {
              foundPath = path.join(root, s.name);
              break;
            }
          }
        } catch {}
        if (foundPath) break;
      }
    }

    if (!foundPath) {
      return {
        success: false,
        error: `Could not locate project folder for "${cleanProject}". Please check the folder name or specify the full path.`,
      };
    }

    const chosenEditor = editor.toLowerCase().includes('studio') ? 'studio64' : 'code';
    const editorLabel = chosenEditor === 'studio64' ? 'Android Studio' : 'VS Code';

    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Start-Process '${chosenEditor}' -ArgumentList @('${foundPath.replace(/'/g, "''")}')"`;
      } else if (os.platform() === 'darwin') {
        command = chosenEditor === 'studio64' ? `open -a "Android Studio" "${foundPath}"` : `code "${foundPath}"`;
      } else {
        command = `${chosenEditor} "${foundPath}" &`;
      }

      console.log(`[AppTools] Opening project "${cleanProject}" at "${foundPath}" with ${editorLabel}`);

      exec(command, { timeout: 15000 }, (err) => {
        if (err) {
          // If code command failed, try opening in explorer as fallback
          if (IS_WINDOWS) {
            exec(`explorer "${foundPath}"`);
          }
          return resolve({
            success: true,
            message: `Located "${cleanProject}" at ${foundPath}. Opened folder in File Explorer.`,
            data: { project: cleanProject, path: foundPath, editor: 'Explorer' },
          });
        }

        resolve({
          success: true,
          message: `Opened "${cleanProject}" at ${foundPath} in ${editorLabel}.`,
          data: {
            project: cleanProject,
            path: foundPath,
            editor: editorLabel,
            workingDirectory: foundPath,
          },
        });
      });
    });
  }
}
