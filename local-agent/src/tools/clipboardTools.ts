import { exec } from 'node:child_process';
import os from 'node:os';
import type { ToolExecutionResult } from '../types.ts';

const IS_WINDOWS = os.platform() === 'win32';

export class ClipboardTools {
  /**
   * Reads clipboard contents on explicit request.
   */
  public static async getClipboard(): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';

      if (IS_WINDOWS) {
        command = `powershell -NoProfile -Command "Get-Clipboard"`;
      } else if (os.platform() === 'darwin') {
        command = 'pbpaste';
      } else {
        command = 'xclip -selection clipboard -o 2>/dev/null || xsel --clipboard --output 2>/dev/null || true';
      }

      console.log('[ClipboardTools] Reading clipboard contents on explicit user request');

      exec(command, { timeout: 8000 }, (err, stdout) => {
        if (err) {
          return resolve({
            success: false,
            error: `Failed to read clipboard: ${err.message}`,
          });
        }

        const text = (stdout || '').trim();
        resolve({
          success: true,
          message: text ? `Clipboard contains: "${text.slice(0, 80)}${text.length > 80 ? '...' : ''}"` : 'Clipboard is empty.',
          data: { content: text },
        });
      });
    });
  }

  /**
   * Sets clipboard text.
   */
  public static async setClipboard(text: string): Promise<ToolExecutionResult> {
    if (text === undefined || text === null) {
      return { success: false, error: 'Text to copy must be provided.' };
    }

    return new Promise((resolve) => {
      let command = '';

      if (IS_WINDOWS) {
        const escaped = text.replace(/'/g, "''");
        command = `powershell -NoProfile -Command "Set-Clipboard -Value '${escaped}'"`;
      } else if (os.platform() === 'darwin') {
        command = `printf '%s' "${text.replace(/"/g, '\\"')}" | pbcopy`;
      } else {
        command = `printf '%s' "${text.replace(/"/g, '\\"')}" | xclip -selection clipboard 2>/dev/null || true`;
      }

      console.log(`[ClipboardTools] Setting clipboard contents (${text.length} chars)`);

      exec(command, { timeout: 8000 }, (err) => {
        if (err) {
          return resolve({
            success: false,
            error: `Failed to set clipboard: ${err.message}`,
          });
        }

        resolve({
          success: true,
          message: 'Copied to clipboard successfully.',
          data: { length: text.length },
        });
      });
    });
  }
}
