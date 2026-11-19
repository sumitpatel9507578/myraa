import { exec } from 'node:child_process';
import os from 'node:os';
import { PythonBridge } from '../pythonBridge.ts';
import type { ToolExecutionResult } from '../types.ts';

const IS_WINDOWS = os.platform() === 'win32';

export class KeyboardTools {
  /**
   * Types specified text into the currently active window.
   */
  public static async keyboardType(text: string, pressEnter: boolean = false): Promise<ToolExecutionResult> {
    if (!text) {
      return { success: false, error: 'Text to type must be provided.' };
    }

    const pyRes = await PythonBridge.call('keyboard_type', { text, pressEnter });
    if (pyRes?.success) return pyRes;

    return new Promise((resolve) => {
      const escapedText = text
        .replace(/[{}]/g, '{$&}')
        .replace(/[+^%~()[\]]/g, '{$&}')
        .replace(/"/g, '`"');

      let command = '';
      if (IS_WINDOWS) {
        const enterPart = pressEnter ? '{ENTER}' : '';
        command = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait(\\"${escapedText}${enterPart}\\")"`;
      } else if (os.platform() === 'darwin') {
        command = `osascript -e 'tell application "System Events" to keystroke "${text.replace(/"/g, '\\"')}"'`;
      } else {
        command = `xdotool type --delay 20 "${text.replace(/"/g, '\\"')}" 2>/dev/null || true`;
      }

      console.log(`[KeyboardTools] Typing text (${text.length} chars)`);

      exec(command, { timeout: 10000 }, (err) => {
        if (err) {
          return resolve({
            success: false,
            error: `Failed to simulate keyboard typing: ${err.message}`,
          });
        }

        resolve({
          success: true,
          message: `Typed "${text.slice(0, 30)}${text.length > 30 ? '...' : ''}" into active window.`,
          data: { length: text.length },
        });
      });
    });
  }

  /**
   * Presses special keys or keyboard shortcuts.
   */
  public static async keyboardPress(keyCombination: string): Promise<ToolExecutionResult> {
    if (!keyCombination || !keyCombination.trim()) {
      return { success: false, error: 'Key combination must be provided.' };
    }

    const pyRes = await PythonBridge.call('keyboard_press', { key: keyCombination.trim() });
    if (pyRes?.success) return pyRes;

    const clean = keyCombination.trim().toLowerCase();

    const SEND_KEYS_MAP: Record<string, string> = {
      enter: '{ENTER}',
      return: '{ENTER}',
      escape: '{ESC}',
      esc: '{ESC}',
      tab: '{TAB}',
      backspace: '{BS}',
      delete: '{DEL}',
      del: '{DEL}',
      up: '{UP}',
      down: '{DOWN}',
      left: '{LEFT}',
      right: '{RIGHT}',
      space: ' ',
      'ctrl+c': '^c',
      'ctrl+v': '^v',
      'ctrl+s': '^s',
      'ctrl+z': '^z',
      'ctrl+a': '^a',
      'ctrl+f': '^f',
      'alt+tab': '%{TAB}',
      'alt+f4': '%{F4}',
      win: '^{ESC}',
      windows: '^{ESC}',
    };

    const sendKey = SEND_KEYS_MAP[clean] || (clean.length === 1 ? clean : `{${clean.toUpperCase()}}`);

    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${sendKey}')"`;
      } else if (os.platform() === 'darwin') {
        command = `osascript -e 'tell application "System Events" to key code 36'`;
      } else {
        command = `xdotool key ${clean} 2>/dev/null || true`;
      }

      console.log(`[KeyboardTools] Pressing key: ${clean} (${sendKey})`);

      exec(command, { timeout: 8000 }, (err) => {
        if (err) {
          return resolve({
            success: false,
            error: `Failed to press key "${keyCombination}": ${err.message}`,
          });
        }

        resolve({
          success: true,
          message: `Pressed ${keyCombination}.`,
          data: { key: keyCombination },
        });
      });
    });
  }

  /**
   * Alias for keyboardPress to trigger shortcut combinations (e.g. Ctrl+C, Alt+Tab).
   */
  public static async keyboardHotkey(hotkey: string): Promise<ToolExecutionResult> {
    const pyRes = await PythonBridge.call('keyboard_hotkey', { hotkey: (hotkey || '').trim() });
    if (pyRes?.success) return pyRes;
    return this.keyboardPress(hotkey);
  }
}
