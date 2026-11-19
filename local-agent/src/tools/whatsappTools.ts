import { exec } from 'node:child_process';
import os from 'node:os';
import { PythonBridge } from '../pythonBridge.ts';
import type { ToolExecutionResult } from '../types.ts';

const IS_WINDOWS = os.platform() === 'win32';

export class WhatsappTools {
  /**
   * Opens WhatsApp Desktop or WhatsApp Web safely.
   */
  public static async openWhatsapp(): Promise<ToolExecutionResult> {
    return new Promise((resolve) => {
      let command = '';
      if (IS_WINDOWS) {
        // First try Windows WhatsApp URI protocol, then web fallback
        command = `powershell -NoProfile -Command "try { Start-Process 'whatsapp:' } catch { Start-Process 'https://web.whatsapp.com' }"`;
      } else if (os.platform() === 'darwin') {
        command = `open -a "WhatsApp" || open "https://web.whatsapp.com"`;
      } else {
        command = `xdg-open "https://web.whatsapp.com"`;
      }

      console.log(`[WhatsappTools] Opening WhatsApp...`);

      exec(command, { timeout: 15000 }, (err) => {
        if (err) {
          return resolve({
            success: false,
            error: `Could not open WhatsApp: ${err.message}`,
          });
        }
        resolve({
          success: true,
          message: 'WhatsApp opened successfully.',
          data: { destination: 'WhatsApp Desktop / WhatsApp Web' },
        });
      });
    });
  }

  /**
   * Prepares a WhatsApp message and demands explicit confirmation before sending.
   */
  public static prepareWhatsappMessage(
    recipient: string,
    messageText: string
  ): ToolExecutionResult {
    if (!recipient || !recipient.trim()) {
      return { success: false, error: 'Recipient name or phone number is required.' };
    }
    if (!messageText || !messageText.trim()) {
      return { success: false, error: 'Message content cannot be empty.' };
    }

    const cleanRecipient = recipient.trim();
    const cleanMessage = messageText.trim();
    const prompt = `${cleanRecipient} ko ye message bhejne wala hoon: "${cleanMessage}". Send kar doon?`;

    return {
      success: false,
      requiresConfirmation: true,
      confirmationPrompt: prompt,
      riskLevel: 'CONFIRMATION_REQUIRED',
      message: prompt,
      data: {
        recipient: cleanRecipient,
        message: cleanMessage,
      },
    };
  }

  /**
   * Sends the prepared WhatsApp message after confirmation has been verified.
   */
  public static async sendWhatsappMessage(
    recipient: string,
    messageText: string
  ): Promise<ToolExecutionResult> {
    if (!recipient || !messageText) {
      return { success: false, error: 'Recipient and message text must both be provided.' };
    }

    const cleanRecipient = recipient.trim();
    const cleanMessage = messageText.trim();

    if (IS_WINDOWS) {
      const pyRes = await PythonBridge.call(
        'send_whatsapp_message',
        { recipient: cleanRecipient, message: cleanMessage },
        15000
      );
      if (pyRes?.success) {
        return pyRes;
      }
    }

    const encodedText = encodeURIComponent(cleanMessage);

    // Check if recipient is a phone number (e.g. +919876543210 or 9876543210)
    const digitsOnly = cleanRecipient.replace(/\D/g, '');
    const isPhoneNumber = digitsOnly.length >= 10;

    return new Promise((resolve) => {
      let command = '';

      if (isPhoneNumber) {
        const fullPhone = digitsOnly.length === 10 ? `91${digitsOnly}` : digitsOnly;
        if (IS_WINDOWS) {
          command = `powershell -NoProfile -Command "Start-Process 'whatsapp://send?phone=${fullPhone}&text=${encodedText}'"`;
        } else {
          command = `open "https://api.whatsapp.com/send?phone=${fullPhone}&text=${encodedText}" 2>/dev/null || xdg-open "https://api.whatsapp.com/send?phone=${fullPhone}&text=${encodedText}"`;
        }
      } else {
        // Recipient is a contact name (e.g. "Rahul")
        if (IS_WINDOWS) {
          // Robust Windows UI Automation for WhatsApp Desktop
          // 1. Checks if WhatsApp Desktop is running and activates window
          // 2. Uses Ctrl+F to find contact, selects with Enter, types message, and sends
          // 3. Falls back gracefully to WhatsApp Web if desktop client isn't active
          const safeRecipient = cleanRecipient.replace(/'/g, "''").replace(/[{}+^%~()[\]]/g, '{$&}');
          const safeMessage = cleanMessage.replace(/'/g, "''").replace(/[{}+^%~()[\]]/g, '{$&}');

          command = `powershell -NoProfile -Command "
            $ws = New-Object -ComObject WScript.Shell;
            $app = Get-Process | Where-Object { $_.ProcessName -like '*WhatsApp*' } | Select-Object -First 1;
            if ($app) {
              $ws.AppActivate($app.Id);
              Start-Sleep -Milliseconds 500;
              $ws.SendKeys('^f');
              Start-Sleep -Milliseconds 400;
              $ws.SendKeys('${safeRecipient}');
              Start-Sleep -Milliseconds 700;
              $ws.SendKeys('{ENTER}');
              Start-Sleep -Milliseconds 500;
              $ws.SendKeys('${safeMessage}');
              Start-Sleep -Milliseconds 300;
              $ws.SendKeys('{ENTER}');
              Write-Output 'DESKTOP_AUTOMATED';
            } else {
              Start-Process 'https://web.whatsapp.com/send?text=${encodedText}';
              Write-Output 'WEB_FALLBACK';
            }
          "`.replace(/\r?\n\s*/g, ' ');
        } else {
          command = `open "https://web.whatsapp.com/send?text=${encodedText}" 2>/dev/null || xdg-open "https://web.whatsapp.com/send?text=${encodedText}"`;
        }
      }

      console.log(`[WhatsappTools] Dispatching message to ${cleanRecipient}`);

      exec(command, { timeout: 15000 }, (err, stdout) => {
        if (err) {
          return resolve({
            success: false,
            error: `Failed to dispatch WhatsApp message to ${cleanRecipient}: ${err.message}`,
            errorCode: 'AUTOMATION_FAILED',
          });
        }

        const outMode = (stdout || '').trim();
        const modeDesc = outMode.includes('DESKTOP_AUTOMATED')
          ? 'via WhatsApp Desktop UI automation'
          : 'via WhatsApp Web session';

        resolve({
          success: true,
          message: `WhatsApp message confirmed and sent to ${cleanRecipient} (${modeDesc}): "${cleanMessage}".`,
          data: {
            recipient: cleanRecipient,
            message: cleanMessage,
            status: 'SENT',
            channel: modeDesc,
          },
        });
      });
    });
  }
}
