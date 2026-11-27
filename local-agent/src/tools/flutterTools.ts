import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AppTools } from './appTools.ts';
import { ProcessTools } from './processTools.ts';
import { FileTools } from './fileTools.ts';
import type { ToolExecutionResult } from '../types.ts';

const HOME_DIR = os.homedir();

export class FlutterTools {
  /**
   * Visibly creates a new Flutter project and opens it in Android Studio or VS Code.
   */
  public static async createFlutterProject(
    projectName: string,
    projectLocation?: string,
    editor: string = 'studio',
    useAndroidStudioUi: boolean = true,
    openAfterCreate: boolean = true
  ): Promise<ToolExecutionResult> {
    if (!projectName || !projectName.trim()) {
      return { success: false, error: 'Flutter project name must be provided.' };
    }

    // Sanitize Flutter project name (lowercase letters, numbers, underscores)
    const cleanName = projectName.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const targetParentDir = projectLocation
      ? FileTools.resolveSafePath(projectLocation)
      : path.join(HOME_DIR, 'Projects');

    const projectFullPath = path.join(targetParentDir, cleanName);

    try {
      if (!fs.existsSync(targetParentDir)) {
        fs.mkdirSync(targetParentDir, { recursive: true });
      }

      console.log(`[FlutterTools] Visibly creating Flutter project "${cleanName}" at "${projectFullPath}"`);

      // Step 1: If Android Studio UI requested, focus Android Studio window first
      if (editor.includes('studio') && useAndroidStudioUi) {
        console.log(`[FlutterTools] Bringing Android Studio to foreground on desktop...`);
        const studioOpen = await AppTools.isAndroidStudioRunning();
        if (studioOpen) {
          await AppTools.focusWindow('Android Studio');
        } else {
          await AppTools.openApp('Android Studio');
        }
      }

      // Step 2: Create Flutter project using flutter CLI with visible feedback
      const createCmd = `flutter create --org com.example "${cleanName}"`;
      const cmdResult = await ProcessTools.runCommand(createCmd, targetParentDir, true, true);

      if (!cmdResult.success && !fs.existsSync(projectFullPath)) {
        return {
          success: false,
          error: `Failed creating Flutter project "${cleanName}": ${cmdResult.error || cmdResult.message}`,
        };
      }

      // Step 3: Open newly created project in Android Studio / VS Code
      let openResult: ToolExecutionResult | null = null;
      if (openAfterCreate) {
        const chosenEditor = editor.includes('studio') ? 'studio' : 'code';
        openResult = await AppTools.openProject(cleanName, chosenEditor);
      }

      return {
        success: true,
        message: `Flutter project "${cleanName}" created successfully at ${projectFullPath}.${
          openResult?.success ? ` Opened in ${editor.includes('studio') ? 'Android Studio' : 'VS Code'}.` : ''
        }`,
        data: {
          projectName: cleanName,
          path: projectFullPath,
          editor,
          opened: Boolean(openResult?.success),
        },
      };
    } catch (err: any) {
      return {
        success: false,
        error: `Error creating Flutter project: ${err.message}`,
      };
    }
  }

  /**
   * Executes a Flutter command (flutter pub get, flutter run, flutter build) with visible output.
   */
  public static async runFlutterCommand(
    command: string,
    workingDir?: string,
    visible: boolean = true
  ): Promise<ToolExecutionResult> {
    if (!command || !command.trim()) {
      return { success: false, error: 'Flutter command must be provided.' };
    }

    const cleanCmd = command.trim().startsWith('flutter') ? command.trim() : `flutter ${command.trim()}`;
    const targetDir = workingDir ? FileTools.resolveSafePath(workingDir) : HOME_DIR;

    return ProcessTools.runCommand(cleanCmd, targetDir, true, visible);
  }
}
