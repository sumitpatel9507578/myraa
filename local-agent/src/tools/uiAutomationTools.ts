import { PythonBridge } from '../pythonBridge.ts';
import type { ToolExecutionResult } from '../types.ts';

export class UiAutomationTools {
  /**
   * Returns current active foreground window title and process name.
   */
  public static async getActiveWindow(): Promise<ToolExecutionResult> {
    const pyRes = await PythonBridge.call('get_active_window');
    if (pyRes) return pyRes;
    return { success: false, error: 'Python engine unavailable to inspect active window.' };
  }

  /**
   * Snaps a window to left, right, top, bottom, or full screen.
   */
  public static async snapWindow(target?: string, side: string = 'left'): Promise<ToolExecutionResult> {
    const pyRes = await PythonBridge.call('snap_window', { target: target || '', side });
    if (pyRes) return pyRes;
    return { success: false, error: 'Python engine unavailable for window snapping.' };
  }

  /**
   * Inspects clickable buttons, input fields, tabs, and menu items in the active or target app.
   */
  public static async readUiTree(windowTitle?: string, maxDepth: number = 4): Promise<ToolExecutionResult> {
    const pyRes = await PythonBridge.call('read_ui_tree', {
      windowTitle: windowTitle || '',
      maxDepth,
    });
    if (pyRes) return pyRes;
    return { success: false, error: 'Python UI Automation engine unavailable.' };
  }

  /**
   * Finds any visible UI element (button, tab, menu, textbox) by name and clicks it.
   */
  public static async clickUiElement(
    name: string,
    windowTitle?: string,
    controlType?: string
  ): Promise<ToolExecutionResult> {
    if (!name || !name.trim()) {
      return { success: false, error: 'UI element name must be provided.' };
    }
    const pyRes = await PythonBridge.call('click_ui_element', {
      name: name.trim(),
      windowTitle: windowTitle || '',
      controlType: controlType || '',
    });
    if (pyRes) return pyRes;
    return { success: false, error: 'Python UI Automation engine unavailable.' };
  }

  /**
   * Runs a multi-step chained desktop automation workflow sequence.
   */
  public static async runWorkflow(steps: Array<{ action: string; args?: Record<string, any>; delayAfter?: number }>): Promise<ToolExecutionResult> {
    if (!Array.isArray(steps) || steps.length === 0) {
      return { success: false, error: 'Workflow steps array must be provided.' };
    }
    const pyRes = await PythonBridge.call('run_workflow', { steps }, 30000);
    if (pyRes) return pyRes;
    return { success: false, error: 'Python workflow runner unavailable.' };
  }

  /**
   * Returns Python automation daemon health and installed library status.
   */
  public static async getPythonStatus(): Promise<ToolExecutionResult> {
    const status = await PythonBridge.getStatus();
    return {
      success: status.available,
      message: status.available
        ? `Python ${status.pythonVersion || '3'} automation active. Missing optional packages: ${
            status.missingPackages?.length ? status.missingPackages.join(', ') : 'none'
          }.`
        : status.lastError || 'Python 3 is not available on this system.',
      data: status,
    };
  }

  /**
   * Installs all Python UI automation dependencies into python-agent/.venv.
   */
  public static async setupPythonAutomation(): Promise<ToolExecutionResult> {
    return PythonBridge.setupDependencies();
  }

  /**
   * Starts native Python hardware microphone capture (16kHz Int16 PCM).
   */
  public static async startPythonMic(device?: number | string): Promise<ToolExecutionResult> {
    return PythonBridge.startMic(device);
  }

  /**
   * Stops native Python hardware microphone capture.
   */
  public static async stopPythonMic(): Promise<ToolExecutionResult> {
    return PythonBridge.stopMic();
  }

  /**
   * Lists audio input devices discovered by Python.
   */
  public static async listAudioDevices(): Promise<ToolExecutionResult> {
    return PythonBridge.listAudioDevices();
  }
}
