import { PermissionManager } from './permissions/permissionManager.ts';
import { AppTools } from './tools/appTools.ts';
import { BrowserTools } from './tools/browserTools.ts';
import { FileTools } from './tools/fileTools.ts';
import { SystemTools } from './tools/systemTools.ts';
import { KeyboardTools } from './tools/keyboardTools.ts';
import { MouseTools } from './tools/mouseTools.ts';
import { ClipboardTools } from './tools/clipboardTools.ts';
import { ScreenshotTools } from './tools/screenshotTools.ts';
import { ProcessTools } from './tools/processTools.ts';
import { WhatsappTools } from './tools/whatsappTools.ts';
import { UiAutomationTools } from './tools/uiAutomationTools.ts';
import { FlutterTools } from './tools/flutterTools.ts';
import { JobTools } from './tools/jobTools.ts';
import { AuditLogger } from './security/auditLogger.ts';

import type { ToolExecutionResult } from './types.ts';

/**
 * Universal Dispatcher for all Windows Desktop Tools.
 * Shared between Electron Main Process (IPC) and HTTP Local Agent.
 */
export async function dispatchToolExecution(
  tool: string,
  args: Record<string, any> = {},
  isConfirmed: boolean = false
): Promise<ToolExecutionResult> {
  const risk = PermissionManager.getRiskLevel(tool, args);

  if (risk === 'BLOCKED') {
    const blockedResult: ToolExecutionResult = {
      success: false,
      riskLevel: 'BLOCKED',
      error: `Security Policy Blocked: Action "${tool}" is not permitted on this Windows computer.`,
    };
    AuditLogger.log(tool, args, 'BLOCKED', false, blockedResult);
    return blockedResult;
  }

  // Handle voice/manual confirmation requirement for high-risk tools
  if (tool !== 'run_command' && tool !== 'confirm_action' && risk === 'CONFIRMATION_REQUIRED' && !isConfirmed) {
    let prompt = `Should I perform this ${tool} operation?`;

    if (tool === 'delete_file') {
      prompt = `Are you sure you want to permanently delete "${args.filePath || args.path || 'this item'}"? Please say yes or no.`;
    } else if (tool === 'move_file') {
      prompt = `Should I move "${args.source || 'this item'}" to "${args.destination || 'destination'}"?`;
    } else if (tool === 'close_app') {
      prompt = `Closing "${args.appName}" might lose unsaved work. Should I proceed?`;
    } else if (tool === 'close_window') {
      prompt = `Should I close the window for "${args.target || 'current application'}"?`;
    } else if (tool === 'prepare_whatsapp_message' || tool === 'send_whatsapp_message') {
      prompt = `${args.recipient || args.contact || 'User'} ko ye message bhejne wala hoon: "${args.message}". Send kar doon?`;
    }

    const pending = PermissionManager.createPendingAction(tool, args, risk, prompt);
    const pendingResult: ToolExecutionResult = {
      success: false,
      requiresConfirmation: true,
      actionId: pending.id,
      confirmationPrompt: prompt,
      riskLevel: 'CONFIRMATION_REQUIRED',
      message: prompt,
    };
    AuditLogger.log(tool, args, risk, false, pendingResult);
    return pendingResult;
  }

  let executionResult: ToolExecutionResult;

  switch (tool) {
    // 1. Applications & Window Management
    case 'open_app':
      executionResult = await AppTools.openApp(args.appName || args.app);
      break;
    case 'search_installed_apps':
      executionResult = await AppTools.searchInstalledApps(args.query || args.appName || args.app);
      break;
    case 'open_project':
      executionResult = await AppTools.openProject(args.projectName || args.project, args.editor);
      break;
    case 'create_flutter_project':
      executionResult = await FlutterTools.createFlutterProject(
        args.projectName || args.project || args.name,
        args.projectLocation || args.location || args.directory,
        args.editor || 'studio',
        args.useAndroidStudioUi !== false,
        args.openAfterCreate !== false
      );
      break;
    case 'run_flutter_command':
      executionResult = await FlutterTools.runFlutterCommand(args.command, args.workingDir, args.visible !== false);
      break;
    case 'close_app':
      executionResult = await AppTools.closeApp(args.appName || args.app, args.force);
      break;
    case 'list_running_apps':
      executionResult = await AppTools.listRunningApps();
      break;
    case 'list_windows':
      executionResult = await AppTools.listWindows();
      break;
    case 'focus_window':
      executionResult = await AppTools.focusWindow(args.target || args.appName || args.windowTitle);
      break;
    case 'minimize_window':
      executionResult = await AppTools.minimizeWindow(args.target || args.appName);
      break;
    case 'maximize_window':
      executionResult = await AppTools.maximizeWindow(args.target || args.appName);
      break;
    case 'snap_window':
      executionResult = await UiAutomationTools.snapWindow(args.target || args.appName, args.side || 'left');
      break;
    case 'get_active_window':
      executionResult = await UiAutomationTools.getActiveWindow();
      break;
    case 'close_window':
      executionResult = await AppTools.closeWindow(args.target || args.appName);
      break;

    // 2. Browser Operations
    case 'open_website':
      executionResult = await BrowserTools.openWebsite(args.url || args.website);
      break;
    case 'browser_search':
      executionResult = await BrowserTools.browserSearch(args.query, args.engine);
      break;
    case 'browser_navigate':
      executionResult = await BrowserTools.browserNavigate(args.url);
      break;
    case 'browser_back':
      executionResult = await BrowserTools.browserBack();
      break;
    case 'browser_forward':
      executionResult = await BrowserTools.browserForward();
      break;
    case 'browser_refresh':
      executionResult = await BrowserTools.browserRefresh();
      break;
    case 'browser_new_tab':
      executionResult = await BrowserTools.browserNewTab(args.url);
      break;
    case 'browser_close_tab':
      executionResult = await BrowserTools.browserCloseTab();
      break;
    case 'browser_get_title':
      executionResult = await BrowserTools.browserGetTitle();
      break;
    case 'browser_click':
      executionResult = await BrowserTools.browserClick(args.x, args.y);
      break;
    case 'browser_type':
      executionResult = await BrowserTools.browserType(args.text, args.pressEnter);
      break;

    // 3. File Operations
    case 'search_files':
      executionResult = await FileTools.searchFiles(args.query || args.filename, args.directory);
      break;
    case 'list_directory':
      executionResult = await FileTools.listDirectory(args.dirPath || args.path || args.directory);
      break;
    case 'create_folder':
      executionResult = await FileTools.createFolder(args.folderPath || args.path);
      break;
    case 'create_file':
      executionResult = await FileTools.createFile(args.filePath || args.path, args.content);
      break;
    case 'read_file':
      executionResult = await FileTools.readFile(args.filePath || args.path, args.maxBytes);
      break;
    case 'write_file':
      executionResult = await FileTools.writeFile(args.filePath || args.path, args.content);
      break;
    case 'append_file':
      executionResult = await FileTools.appendFile(args.filePath || args.path, args.content);
      break;
    case 'update_file':
      executionResult = await FileTools.updateFile(args.filePath || args.path, args.search, args.replace);
      break;
    case 'rename_file':
      executionResult = await FileTools.renameFile(args.oldPath || args.source, args.newPath || args.destination);
      break;
    case 'copy_file':
      executionResult = await FileTools.copyFile(args.source, args.destination);
      break;
    case 'move_file':
      executionResult = await FileTools.moveFile(args.source, args.destination);
      break;
    case 'delete_file':
      executionResult = await FileTools.deleteFile(args.filePath || args.path);
      break;
    case 'get_file_info':
      executionResult = await FileTools.getFileInfo(args.filePath || args.path);
      break;

    // 4. WhatsApp
    case 'open_whatsapp':
      executionResult = await WhatsappTools.openWhatsapp();
      break;
    case 'prepare_whatsapp_message':
      executionResult = WhatsappTools.prepareWhatsappMessage(args.recipient || args.contact, args.message);
      break;
    case 'send_whatsapp_message':
      executionResult = await WhatsappTools.sendWhatsappMessage(args.recipient || args.contact, args.message);
      break;

    // 5. Screenshots & Screen Display
    case 'take_screenshot':
      executionResult = await ScreenshotTools.takeScreenshot();
      break;
    case 'start_live_monitoring':
      executionResult = await ScreenshotTools.startLiveMonitoring();
      break;
    case 'get_screen_info':
      executionResult = await ScreenshotTools.getScreenInfo();
      break;
    case 'get_screen_size':
      executionResult = await MouseTools.getScreenSize();
      break;

    // 6. Keyboard & Shortcuts
    case 'keyboard_type':
      executionResult = await KeyboardTools.keyboardType(args.text, Boolean(args.pressEnter));
      break;
    case 'keyboard_press':
      executionResult = await KeyboardTools.keyboardPress(args.key || args.combination);
      break;
    case 'keyboard_hotkey':
      executionResult = await KeyboardTools.keyboardHotkey(args.hotkey || args.key || args.combination);
      break;

    // 7. Mouse & Input
    case 'mouse_move':
      executionResult = await MouseTools.mouseMove(args.x, args.y);
      break;
    case 'mouse_click':
      executionResult = await MouseTools.mouseClick(args.button, args.x, args.y);
      break;
    case 'mouse_double_click':
      executionResult = await MouseTools.mouseDoubleClick(args.x, args.y);
      break;
    case 'mouse_right_click':
      executionResult = await MouseTools.mouseRightClick(args.x, args.y);
      break;
    case 'mouse_drag':
      executionResult = await MouseTools.mouseDrag(args.endX, args.endY, args.startX, args.startY);
      break;
    case 'get_mouse_position':
      executionResult = await MouseTools.getMousePosition();
      break;
    case 'mouse_scroll':
      executionResult = await MouseTools.mouseScroll(args.direction, args.clicks);
      break;

    // 7b. Python Desktop UI Automation & Workflows
    case 'read_ui_tree':
      executionResult = await UiAutomationTools.readUiTree(args.windowTitle, args.maxDepth);
      break;
    case 'click_ui_element':
      executionResult = await UiAutomationTools.clickUiElement(args.name, args.windowTitle, args.controlType);
      break;
    case 'run_automation_workflow':
      executionResult = await UiAutomationTools.runWorkflow(args.steps);
      break;
    case 'get_python_agent_status':
      executionResult = await UiAutomationTools.getPythonStatus();
      break;
    case 'setup_python_automation':
      executionResult = await UiAutomationTools.setupPythonAutomation();
      break;
    case 'start_python_mic':
      executionResult = await UiAutomationTools.startPythonMic(args.device);
      break;
    case 'stop_python_mic':
      executionResult = await UiAutomationTools.stopPythonMic();
      break;
    case 'list_audio_devices':
      executionResult = await UiAutomationTools.listAudioDevices();
      break;

    // 7c. Autonomous Job Search & Auto-Apply
    case 'auto_apply_jobs':
      executionResult = await JobTools.autoApplyJobs(
        args.keywords || args.query || args.role,
        args.platforms,
        args.location,
        args.resumePath || args.resume
      );
      break;
    case 'export_applied_jobs_excel':
      executionResult = await JobTools.exportAppliedJobsExcel();
      break;
    case 'configure_job_profile':
      executionResult = await JobTools.configureJobProfile(args.resumePath || args.resume);
      break;


    // 8. Clipboard
    case 'get_clipboard':
      executionResult = await ClipboardTools.getClipboard();
      break;
    case 'set_clipboard':
      executionResult = await ClipboardTools.setClipboard(args.text);
      break;

    // 9. System Diagnostics & Error Auto-Fixing
    case 'analyze_and_fix_error':
      executionResult = await SystemTools.analyzeAndFixError(
        args.errorDescription || args.error,
        args.targetFile || args.filePath,
        args.fixCode || args.code,
        args.shellCommand || args.command
      );
      break;
    case 'get_system_status':
      executionResult = await SystemTools.getSystemStatus();
      break;
    case 'get_cpu_usage':
      executionResult = await SystemTools.getCpuUsage();
      break;
    case 'get_memory_usage':
      executionResult = await SystemTools.getMemoryUsage();
      break;
    case 'get_disk_usage':
      executionResult = await SystemTools.getDiskUsage();
      break;
    case 'get_battery_status':
      executionResult = await SystemTools.getBatteryStatus();
      break;
    case 'get_network_status':
      executionResult = await SystemTools.getNetworkStatus();
      break;
    case 'get_current_time':
      executionResult = SystemTools.getCurrentTime();
      break;

    // 10. Volume & Media
    case 'volume_control':
      executionResult = await SystemTools.volumeControl(args.action, args.level);
      break;
    case 'set_volume':
      executionResult = await SystemTools.setVolume(args.level || args.volume || 50);
      break;
    case 'increase_volume':
      executionResult = await SystemTools.increaseVolume();
      break;
    case 'decrease_volume':
      executionResult = await SystemTools.decreaseVolume();
      break;
    case 'mute':
      executionResult = await SystemTools.mute();
      break;
    case 'unmute':
      executionResult = await SystemTools.unmute();
      break;
    case 'media_control':
      executionResult = await SystemTools.mediaControl(args.action);
      break;
    case 'play_media':
      executionResult = await SystemTools.playMedia();
      break;
    case 'pause_media':
      executionResult = await SystemTools.pauseMedia();
      break;
    case 'next_media':
      executionResult = await SystemTools.nextMedia();
      break;
    case 'previous_media':
      executionResult = await SystemTools.previousMedia();
      break;

    // 11. Command Execution & Background Processes
    case 'run_command':
      executionResult = await ProcessTools.runCommand(
        args.command,
        args.workingDirectory || args.workingDir || args.cwd,
        isConfirmed,
        Boolean(args.visible)
      );
      break;
    case 'elevate_command':
      executionResult = await ProcessTools.elevateCommand(args.command, args.workingDirectory, isConfirmed);
      break;
    case 'start_process':
      executionResult = await ProcessTools.startProcess(args.command, args.args, args.workingDirectory);
      break;
    case 'stop_process':
      executionResult = await ProcessTools.stopProcess(args.processId);
      break;
    case 'get_process_status':
      executionResult = await ProcessTools.getProcessStatus(args.processId);
      break;

    // 12. Voice confirmation handler
    case 'confirm_action': {
      const act = PermissionManager.resolvePendingAction(args.actionId);
      if (!act) {
        executionResult = { success: false, error: 'Pending action not found or expired.' };
        break;
      }
      if (args.confirmed === false) {
        executionResult = { success: true, message: `Cancelled ${act.tool} operation.`, data: { cancelled: true } };
        AuditLogger.log(act.tool, act.args, 'SAFE', true, executionResult);
        return executionResult;
      }
      return dispatchToolExecution(act.tool, act.args, true);
    }

    default:
      executionResult = {
        success: false,
        error: `Unknown desktop tool: "${tool}". Supported tools include open_app, open_website, search_files, run_command, etc.`,
      };
  }

  AuditLogger.log(tool, args, risk, isConfirmed, executionResult);
  return executionResult;
}
