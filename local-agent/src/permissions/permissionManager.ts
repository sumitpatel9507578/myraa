import crypto from 'node:crypto';
import type { RiskLevel, PendingAction } from '../types.ts';

export class PermissionManager {
  private static pendingActions: Map<string, PendingAction> = new Map();
  private static trustedTools: Set<string> = new Set([
    'open_app',
    'open_website',
    'volume_control',
    'media_control',
    'get_system_status',
    'get_screen_info',
    'get_clipboard',
    'search_files',
  ]);

  /**
   * Returns default risk level for a given tool name and arguments.
   */
  public static getRiskLevel(toolName: string, args: Record<string, any> = {}): RiskLevel {
    // 1. Permanently Blocked patterns
    if (this.isBlocked(toolName, args)) {
      return 'BLOCKED';
    }

    // 2. Strict Confirmation Required tools
    if (toolName === 'delete_file') {
      return 'CONFIRMATION_REQUIRED';
    }

    if (toolName === 'move_file') {
      return 'CONFIRMATION_REQUIRED';
    }

    if (toolName === 'close_app' && (args.force || args.terminateAll)) {
      return 'CONFIRMATION_REQUIRED';
    }

    if (toolName === 'close_window' && args.force) {
      return 'CONFIRMATION_REQUIRED';
    }

    if (toolName === 'elevate_command') {
      return 'CONFIRMATION_REQUIRED';
    }

    if (toolName === 'prepare_whatsapp_message' || toolName === 'send_whatsapp_message') {
      return 'CONFIRMATION_REQUIRED';
    }

    // 3. Low Risk tools
    const lowRiskTools = [
      'create_folder',
      'create_file',
      'read_file',
      'write_file',
      'append_file',
      'update_file',
      'rename_file',
      'copy_file',
      'keyboard_type',
      'keyboard_press',
      'keyboard_hotkey',
      'mouse_move',
      'mouse_click',
      'mouse_double_click',
      'mouse_right_click',
      'mouse_drag',
      'mouse_scroll',
      'browser_click',
      'browser_type',
      'take_screenshot',
      'set_clipboard',
      'start_process',
      'stop_process',
      'get_process_status',
      'close_window',
      'click_ui_element',
      'run_automation_workflow',
      'setup_python_automation',
    ];

    if (lowRiskTools.includes(toolName)) {
      return 'LOW_RISK';
    }

    // 4. Safe tools
    const safeTools = [
      'open_app',
      'open_project',
      'open_website',
      'volume_control',
      'media_control',
      'get_system_status',
      'get_screen_info',
      'get_clipboard',
      'search_files',
      'confirm_action',
      'list_running_apps',
      'list_windows',
      'focus_window',
      'minimize_window',
      'maximize_window',
      'list_directory',
      'get_file_info',
      'browser_search',
      'browser_navigate',
      'browser_back',
      'browser_forward',
      'browser_refresh',
      'browser_new_tab',
      'browser_close_tab',
      'browser_get_title',
      'get_cpu_usage',
      'get_memory_usage',
      'get_disk_usage',
      'get_battery_status',
      'get_network_status',
      'get_current_time',
      'set_volume',
      'increase_volume',
      'decrease_volume',
      'mute',
      'unmute',
      'play_media',
      'pause_media',
      'next_media',
      'previous_media',
      'get_screen_size',
      'get_mouse_position',
      'get_active_window',
      'snap_window',
      'read_ui_tree',
      'get_python_agent_status',
      'start_python_mic',
      'stop_python_mic',
      'list_audio_devices',
      'open_whatsapp',
      'get_process_status',
    ];

    if (safeTools.includes(toolName)) {
      return 'SAFE';
    }

    // Fallback: default to confirmation required for safety
    return 'CONFIRMATION_REQUIRED';
  }

  /**
   * Checks whether tool execution or target path is unconditionally blocked.
   */
  public static isBlocked(toolName: string, args: Record<string, any> = {}): boolean {
    const rawTarget = JSON.stringify(args).toLowerCase();

    // Block sensitive security files
    const sensitivePatterns = [
      'sam',
      'system32\\config',
      'id_rsa',
      'id_ed25519',
      'shadow',
      'credentials.db',
      'logins.json',
      'master.key',
      '.kdbx',
    ];

    for (const pat of sensitivePatterns) {
      if (rawTarget.includes(pat)) {
        console.warn(`[PermissionManager] BLOCKED attempt accessing sensitive target: ${pat}`);
        return true;
      }
    }

    return false;
  }

  /**
   * Registers a pending action awaiting user voice or UI confirmation.
   * Auto-expires after 60 seconds.
   */
  public static createPendingAction(
    tool: string,
    args: Record<string, any>,
    riskLevel: RiskLevel,
    confirmationPrompt: string
  ): PendingAction {
    const id = `act-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const now = Date.now();
    const action: PendingAction = {
      id,
      tool,
      args,
      riskLevel,
      confirmationPrompt,
      createdAt: now,
      expiresAt: now + 60 * 1000, // 60 seconds TTL
    };

    this.cleanExpired();
    this.pendingActions.set(id, action);
    console.log(`[PermissionManager] Action ${id} registered awaiting confirmation: "${confirmationPrompt}"`);
    return action;
  }

  /**
   * Retrieves pending action by ID if not expired.
   */
  public static getPendingAction(actionId: string): PendingAction | null {
    this.cleanExpired();
    const action = this.pendingActions.get(actionId);
    if (!action) return null;
    if (Date.now() > action.expiresAt) {
      this.pendingActions.delete(actionId);
      return null;
    }
    return action;
  }

  /**
   * Resolves or cancels a pending action.
   */
  public static resolvePendingAction(actionId: string): PendingAction | null {
    const action = this.getPendingAction(actionId);
    if (action) {
      this.pendingActions.delete(actionId);
    }
    return action;
  }

  /**
   * Returns list of currently pending confirmation actions.
   */
  public static listPendingActions(): PendingAction[] {
    this.cleanExpired();
    return Array.from(this.pendingActions.values());
  }

  private static cleanExpired(): void {
    const now = Date.now();
    for (const [id, act] of this.pendingActions.entries()) {
      if (now > act.expiresAt) {
        this.pendingActions.delete(id);
      }
    }
  }
}
