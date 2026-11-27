/**
 * ToolManager: Handles tool/function declarations and execution for Gemini Live,
 * bridging browser actions and Windows desktop commands via LocalAgentClient.
 */
import { LocalAgentClient } from './localAgentClient.ts';

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, any>;
}

export interface ToolResponse {
  id: string;
  name: string;
  response: Record<string, any>;
}

export interface TaskContext {
  currentApplication?: string;
  currentWindow?: string;
  currentFolder?: string;
  currentFile?: string;
  currentProject?: string;
  currentContact?: string;
  currentTask?: string;
  lastToolName?: string;
  lastToolResult?: any;
  updatedAt: number;
}

export class ToolManager {
  private taskContext: TaskContext = { updatedAt: Date.now() };
  private onMemoryStoredCallback?: (fact: string, category: string) => void;
  private onCognitiveEventCallback?: (event: {
    type: 'tool_execution' | 'memory_consolidation' | 'reasoning';
    title: string;
    detail: string;
  }) => void;
  private onActionStatusCallback?: (status: { tool: string; label: string; active: boolean }) => void;
  private onExportTranscriptCallback?: () => { success: boolean; filename: string; count: number };
  private onOpenGameCallback?: (game: string) => void;
  private onMakeChessMoveCallback?: (
    move: string,
    mode: 'stage' | 'execute'
  ) => Promise<{
    success: boolean;
    message: string;
    actionId?: string;
    san?: string;
    spokenDescription?: string;
  }>;
  private onConfirmChessMoveCallback?: (
    actionId: string,
    confirmed: boolean
  ) => Promise<{ success: boolean; message: string; san?: string } | null>;

  public getContext(): TaskContext {
    return { ...this.taskContext };
  }

  public setCallbacks(callbacks: {
    onMemoryStored?: (fact: string, category: string) => void;
    onCognitiveEvent?: (event: {
      type: 'tool_execution' | 'memory_consolidation' | 'reasoning';
      title: string;
      detail: string;
    }) => void;
    onActionStatus?: (status: { tool: string; label: string; active: boolean }) => void;
    onExportTranscript?: () => { success: boolean; filename: string; count: number };
    onOpenGame?: (game: string) => void;
    onMakeChessMove?: (
      move: string,
      mode: 'stage' | 'execute'
    ) => Promise<{
      success: boolean;
      message: string;
      actionId?: string;
      san?: string;
      spokenDescription?: string;
    }>;
    onConfirmChessMove?: (
      actionId: string,
      confirmed: boolean
    ) => Promise<{ success: boolean; message: string; san?: string } | null>;
  }) {
    this.onMemoryStoredCallback = callbacks.onMemoryStored;
    this.onCognitiveEventCallback = callbacks.onCognitiveEvent;
    this.onActionStatusCallback = callbacks.onActionStatus;
    this.onExportTranscriptCallback = callbacks.onExportTranscript;
    this.onOpenGameCallback = callbacks.onOpenGame;
    this.onMakeChessMoveCallback = callbacks.onMakeChessMove;
    this.onConfirmChessMoveCallback = callbacks.onConfirmChessMove;
  }

  /**
   * Returns list of function declarations supported by Myraa in Gemini Live
   */
  public static getFunctionDeclarations() {
    return [
      // 1. Applications
      {
        name: 'open_app',
        description: 'Launches or opens any Windows application by name (e.g. Chrome, Edge, VS Code, Android Studio, Notepad, Calculator, File Explorer, Spotify, WhatsApp). If Android Studio is already open, focuses the existing instance instead of re-opening.',
        parameters: {
          type: 'OBJECT',
          properties: {
            appName: {
              type: 'STRING',
              description: 'The common name of the application to open (e.g. "Chrome", "VS Code", "Notepad", "Android Studio")',
            },
          },
          required: ['appName'],
        },
      },
      {
        name: 'search_installed_apps',
        description: 'Searches Windows Start Menu shortcuts and Program Files to find any installed application by name (e.g. Postman, Figma, Photoshop, Blender).',
        parameters: {
          type: 'OBJECT',
          properties: {
            query: {
              type: 'STRING',
              description: 'The application name to search for (e.g. "Postman", "Photoshop", "Figma", "Blender")',
            },
          },
          required: ['query'],
        },
      },
      {
        name: 'open_project',
        description: 'Locates a developer project by name (e.g. "Momento", "MyFlutterApp") across standard user folders and opens it in VS Code or Android Studio.',
        parameters: {
          type: 'OBJECT',
          properties: {
            projectName: {
              type: 'STRING',
              description: 'The name or folder name of the project to open (e.g. "Momento")',
            },
            editor: {
              type: 'STRING',
              description: 'Editor to launch: "code" for VS Code or "studio" for Android Studio',
            },
          },
          required: ['projectName'],
        },
      },
      {
        name: 'create_flutter_project',
        description: 'Creates a new Flutter project, bringing Android Studio or VS Code to the foreground visibly so the user can watch the project creation live on screen.',
        parameters: {
          type: 'OBJECT',
          properties: {
            projectName: {
              type: 'STRING',
              description: 'The name of the Flutter project to create (e.g. "my_flutter_app")',
            },
            projectLocation: {
              type: 'STRING',
              description: 'Optional parent directory path (e.g. "C:\\Projects" or "D:\\FlutterApps")',
            },
            editor: {
              type: 'STRING',
              description: 'Editor to launch and open project in: "studio" for Android Studio or "code" for VS Code',
            },
          },
          required: ['projectName'],
        },
      },
      {
        name: 'run_flutter_command',
        description: 'Executes a Flutter CLI command (e.g., "flutter pub get", "flutter run", "flutter build") with visible terminal output.',
        parameters: {
          type: 'OBJECT',
          properties: {
            command: {
              type: 'STRING',
              description: 'The Flutter command to run (e.g. "pub get", "run", "clean", "build apk")',
            },
            workingDir: {
              type: 'STRING',
              description: 'Target directory path of the Flutter project',
            },
          },
          required: ['command'],
        },
      },
      {
        name: 'close_app',
        description: 'Closes or terminates a running Windows application.',
        parameters: {
          type: 'OBJECT',
          properties: {
            appName: {
              type: 'STRING',
              description: 'The name of the application to close (e.g. "Chrome", "Notepad")',
            },
            force: {
              type: 'BOOLEAN',
              description: 'Whether to force terminate the application process',
            },
          },
          required: ['appName'],
        },
      },

      // 2. Browser & Navigation
      {
        name: 'open_website',
        description: 'Opens a requested website or URL in the default browser (e.g. YouTube, GitHub, Google, Twitter, or any web address).',
        parameters: {
          type: 'OBJECT',
          properties: {
            url: {
              type: 'STRING',
              description: 'The destination URL or website name (e.g. "https://youtube.com", "github.com", "google.com")',
            },
          },
          required: ['url'],
        },
      },

      // 3. File System
      {
        name: 'search_files',
        description: 'Searches across system drives (C:\\, D:\\, E:\\, etc.) and user folders for files, folders, or Flutter project components (e.g. pubspec.yaml, main.dart).',
        parameters: {
          type: 'OBJECT',
          properties: {
            query: {
              type: 'STRING',
              description: 'The file or folder name to find (e.g. "Momento", "MyProject", "main.dart", "notes.txt")',
            },
            directory: {
              type: 'STRING',
              description: 'Optional root directory to search within (e.g. "C:\\", "D:\\projects", "Downloads")',
            },
          },
          required: ['query'],
        },
      },
      {
        name: 'create_folder',
        description: 'Creates a new folder directory on any drive (C:\\, D:\\, etc.).',
        parameters: {
          type: 'OBJECT',
          properties: {
            folderPath: {
              type: 'STRING',
              description: 'The path or name of the new folder to create (e.g. "D:/FlutterApps/NewApp", "MyProject")',
            },
          },
          required: ['folderPath'],
        },
      },
      {
        name: 'create_file',
        description: 'Creates a new text, Dart, or code file with content on any drive (C:\\, D:\\, etc.).',
        parameters: {
          type: 'OBJECT',
          properties: {
            filePath: {
              type: 'STRING',
              description: 'The destination file path (e.g. "D:/my_flutter_app/lib/main.dart", "notes.txt")',
            },
            content: {
              type: 'STRING',
              description: 'Initial text or code content to write into the file',
            },
          },
          required: ['filePath'],
        },
      },
      {
        name: 'read_file',
        description: 'Reads the text content of any file on C:\\, D:\\, or system drives (including Flutter project files like pubspec.yaml, main.dart).',
        parameters: {
          type: 'OBJECT',
          properties: {
            filePath: {
              type: 'STRING',
              description: 'The path of the file to read (e.g. "C:\\Projects\\app\\pubspec.yaml")',
            },
          },
          required: ['filePath'],
        },
      },
      {
        name: 'copy_file',
        description: 'Copies a file or folder from source to destination.',
        parameters: {
          type: 'OBJECT',
          properties: {
            source: {
              type: 'STRING',
              description: 'The source file or folder path',
            },
            destination: {
              type: 'STRING',
              description: 'The destination folder or file path',
            },
          },
          required: ['source', 'destination'],
        },
      },
      {
        name: 'move_file',
        description: 'Moves or renames a file or folder from source to destination. Potentially destructive moves require confirmation.',
        parameters: {
          type: 'OBJECT',
          properties: {
            source: {
              type: 'STRING',
              description: 'The source path',
            },
            destination: {
              type: 'STRING',
              description: 'The destination path',
            },
          },
          required: ['source', 'destination'],
        },
      },
      {
        name: 'update_file',
        description: 'Updates and replaces specific text within an existing file.',
        parameters: {
          type: 'OBJECT',
          properties: {
            filePath: { type: 'STRING', description: 'Path to the file to update' },
            search: { type: 'STRING', description: 'Existing text to find' },
            replace: { type: 'STRING', description: 'New text to replace it with' },
          },
          required: ['filePath', 'search', 'replace'],
        },
      },
      {
        name: 'delete_file',
        description: 'Permanently deletes a file or directory. IMPORTANT: Always requires user confirmation for safety.',
        parameters: {
          type: 'OBJECT',
          properties: {
            filePath: {
              type: 'STRING',
              description: 'The path of the file or folder to delete',
            },
          },
          required: ['filePath'],
        },
      },

      // 4. Screenshots, Live Monitoring & Autonomous Fixes
      {
        name: 'take_screenshot',
        description: 'Captures a single on-demand screenshot of the user screen when they ask "What am I looking at?", "What is on my screen?", or "Take a screenshot".',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'start_live_monitoring',
        description: 'Starts or requests live desktop screen monitoring to continuously inspect what is happening on the user screen (apps, IDE, build output, errors).',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'analyze_and_fix_error',
        description: 'Diagnoses screen/code errors and automatically applies fixes by editing code files or executing build/repair commands (e.g., flutter pub get, npm install).',
        parameters: {
          type: 'OBJECT',
          properties: {
            errorDescription: {
              type: 'STRING',
              description: 'Brief description of the error observed on screen or terminal',
            },
            targetFile: {
              type: 'STRING',
              description: 'Path of the code file to update or fix',
            },
            fixCode: {
              type: 'STRING',
              description: 'The repaired code content to write into targetFile',
            },
            shellCommand: {
              type: 'STRING',
              description: 'Optional terminal repair command to run (e.g. "flutter pub get", "npm install")',
            },
          },
          required: ['errorDescription'],
        },
      },
      {
        name: 'get_screen_info',
        description: 'Returns the primary display screen resolution and display metrics.',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },

      // 5. Keyboard & Input
      {
        name: 'keyboard_type',
        description: 'Types text into the currently active computer window.',
        parameters: {
          type: 'OBJECT',
          properties: {
            text: {
              type: 'STRING',
              description: 'The exact text string to type',
            },
          },
          required: ['text'],
        },
      },
      {
        name: 'keyboard_press',
        description: 'Presses a keyboard key or hotkey shortcut (e.g. "Enter", "Escape", "Tab", "Ctrl+C", "Ctrl+V", "Ctrl+S", "Alt+Tab", "Windows").',
        parameters: {
          type: 'OBJECT',
          properties: {
            key: {
              type: 'STRING',
              description: 'The key name or combination to press (e.g. "Enter", "Ctrl+S", "Alt+Tab")',
            },
          },
          required: ['key'],
        },
      },

      // 6. Mouse
      {
        name: 'mouse_move',
        description: 'Moves the mouse cursor to screen pixel coordinates (X, Y).',
        parameters: {
          type: 'OBJECT',
          properties: {
            x: { type: 'NUMBER', description: 'Screen X horizontal coordinate' },
            y: { type: 'NUMBER', description: 'Screen Y vertical coordinate' },
          },
          required: ['x', 'y'],
        },
      },
      {
        name: 'mouse_click',
        description: 'Simulates a mouse click (left, right, or double click).',
        parameters: {
          type: 'OBJECT',
          properties: {
            button: {
              type: 'STRING',
              description: 'Type of click: "left", "right", or "double"',
            },
          },
        },
      },

      // 7. Clipboard
      {
        name: 'get_clipboard',
        description: 'Reads current text stored in the system clipboard on explicit user request.',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'set_clipboard',
        description: 'Copies specified text to the system clipboard.',
        parameters: {
          type: 'OBJECT',
          properties: {
            text: {
              type: 'STRING',
              description: 'Text to copy to clipboard',
            },
          },
          required: ['text'],
        },
      },

      // 8. System & Audio
      {
        name: 'get_system_status',
        description: 'Retrieves current computer hardware metrics including CPU usage, RAM usage, and uptime.',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'volume_control',
        description: 'Controls computer speaker volume: volume up, volume down, mute, unmute, or set volume level.',
        parameters: {
          type: 'OBJECT',
          properties: {
            action: {
              type: 'STRING',
              description: 'One of: "volume_up", "volume_down", "mute", "unmute", "set_volume"',
            },
            level: {
              type: 'NUMBER',
              description: 'Volume level from 0 to 100 (for set_volume action)',
            },
          },
          required: ['action'],
        },
      },
      {
        name: 'media_control',
        description: 'Controls system media player playback: play, pause, next track, or previous track.',
        parameters: {
          type: 'OBJECT',
          properties: {
            action: {
              type: 'STRING',
              description: 'One of: "play", "pause", "next", "previous"',
            },
          },
          required: ['action'],
        },
      },

      // 9. Command & Developer Workflow
      {
        name: 'run_command',
        description: 'Runs a guarded command in PowerShell/Terminal (e.g. "flutter pub get", "flutter doctor", "npm install", "git status", "git log"). Validated through CommandGuard allowlist.',
        parameters: {
          type: 'OBJECT',
          properties: {
            command: {
              type: 'STRING',
              description: 'The shell command to run (e.g. "flutter doctor", "npm test", "git status")',
            },
            workingDirectory: {
              type: 'STRING',
              description: 'Optional folder path to run the command in',
            },
          },
          required: ['command'],
        },
      },
      {
        name: 'start_process',
        description: 'Starts a long-running background developer server or application (e.g. "flutter run", "npm start", "node server.js").',
        parameters: {
          type: 'OBJECT',
          properties: {
            command: {
              type: 'STRING',
              description: 'The command to launch in background',
            },
            workingDirectory: {
              type: 'STRING',
              description: 'Optional working directory',
            },
          },
          required: ['command'],
        },
      },
      {
        name: 'stop_process',
        description: 'Terminates an active background process started by Myraa.',
        parameters: {
          type: 'OBJECT',
          properties: {
            processId: {
              type: 'STRING',
              description: 'The ID of the background process to terminate',
            },
          },
          required: ['processId'],
        },
      },
      {
        name: 'get_process_status',
        description: 'Gets current running status, PID, and recent terminal logs of a background process.',
        parameters: {
          type: 'OBJECT',
          properties: {
            processId: {
              type: 'STRING',
              description: 'The ID of the background process to check',
            },
          },
          required: ['processId'],
        },
      },
      {
        name: 'elevate_command',
        description: 'Runs a high-privilege command requiring Windows Administrator rights after explicit voice confirmation. Prompts the Windows UAC dialog.',
        parameters: {
          type: 'OBJECT',
          properties: {
            command: {
              type: 'STRING',
              description: 'The administrator command to execute',
            },
            workingDirectory: {
              type: 'STRING',
              description: 'Optional folder path to run the command in',
            },
          },
          required: ['command'],
        },
      },

      // 10. Voice Confirmation Action
      {
        name: 'confirm_action',
        description: 'Confirms or cancels a staged chess move or high-risk operation that requested voice confirmation after the user says "Yes" or "No".',
        parameters: {
          type: 'OBJECT',
          properties: {
            actionId: {
              type: 'STRING',
              description: 'The ID of the pending chess move or action to confirm or reject',
            },
            confirmed: {
              type: 'BOOLEAN',
              description: 'True if user consented / said yes; false if user rejected / said no',
            },
          },
          required: ['actionId', 'confirmed'],
        },
      },

      // 11. Built-in Intelligence
      {
        name: 'searchKnowledge',
        description: 'Autonomous AGI real-time knowledge retrieval for latest news, facts, weather, technical questions, or web info.',
        parameters: {
          type: 'OBJECT',
          properties: {
            query: {
              type: 'STRING',
              description: 'The search query or factual topic to look up',
            },
          },
          required: ['query'],
        },
      },
      {
        name: 'storeCognitiveMemory',
        description: 'Autonomous memory consolidation: remembers personal user preferences, projects, or key facts permanently.',
        parameters: {
          type: 'OBJECT',
          properties: {
            fact: {
              type: 'STRING',
              description: 'The fact or insight learned about the user',
            },
            category: {
              type: 'STRING',
              description: 'Category: preference, goal, topic, fact, emotion',
            },
          },
          required: ['fact'],
        },
      },
      {
        name: 'getCurrentTime',
        description: 'Gets current local date, day of week, time, and timezone.',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'exportConversationTranscript',
        description: 'Exports the active conversation transcript into a formatted markdown (.md) file for later review and records.',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },

      // 12. WhatsApp Messaging
      {
        name: 'open_whatsapp',
        description: 'Opens WhatsApp Desktop application or WhatsApp Web.',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'prepare_whatsapp_message',
        description: 'Prepares a WhatsApp message to a contact or phone number. Prompts the user aloud for voice confirmation before sending.',
        parameters: {
          type: 'OBJECT',
          properties: {
            recipient: {
              type: 'STRING',
              description: 'Name of the contact (e.g. "Rahul") or phone number with country code (e.g. "+919876543210")',
            },
            message: {
              type: 'STRING',
              description: 'The text message to send',
            },
          },
          required: ['recipient', 'message'],
        },
      },
      {
        name: 'send_whatsapp_message',
        description: 'Sends the confirmed WhatsApp message directly to the recipient.',
        parameters: {
          type: 'OBJECT',
          properties: {
            recipient: {
              type: 'STRING',
              description: 'Contact name or phone number',
            },
            message: {
              type: 'STRING',
              description: 'The message text',
            },
          },
          required: ['recipient', 'message'],
        },
      },

      // 13. Window & Process Management
      {
        name: 'list_running_apps',
        description: 'Lists all open user applications currently running on Windows.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'list_windows',
        description: 'Lists all visible application windows.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'focus_window',
        description: 'Brings an application window to the foreground.',
        parameters: {
          type: 'OBJECT',
          properties: {
            target: { type: 'STRING', description: 'Application name or window title to focus' },
          },
          required: ['target'],
        },
      },
      {
        name: 'minimize_window',
        description: 'Minimizes a specific application window or all windows.',
        parameters: {
          type: 'OBJECT',
          properties: {
            target: { type: 'STRING', description: 'Optional window or app name to minimize' },
          },
        },
      },
      {
        name: 'maximize_window',
        description: 'Maximizes a specific application window.',
        parameters: {
          type: 'OBJECT',
          properties: {
            target: { type: 'STRING', description: 'Optional window or app name to maximize' },
          },
        },
      },
      {
        name: 'close_window',
        description: 'Closes a specific window or the active window.',
        parameters: {
          type: 'OBJECT',
          properties: {
            target: { type: 'STRING', description: 'Optional window or app name to close' },
          },
        },
      },

      // 14. Extended Files
      {
        name: 'list_directory',
        description: 'Lists files and folders inside a given directory.',
        parameters: {
          type: 'OBJECT',
          properties: {
            dirPath: { type: 'STRING', description: 'Folder path to list (e.g. "Downloads", "Documents")' },
          },
        },
      },
      {
        name: 'write_file',
        description: 'Writes or overwrites text content to a file.',
        parameters: {
          type: 'OBJECT',
          properties: {
            filePath: { type: 'STRING', description: 'File path to write' },
            content: { type: 'STRING', description: 'Content to write to the file' },
          },
          required: ['filePath', 'content'],
        },
      },
      {
        name: 'append_file',
        description: 'Appends text content to an existing file.',
        parameters: {
          type: 'OBJECT',
          properties: {
            filePath: { type: 'STRING', description: 'File path to append to' },
            content: { type: 'STRING', description: 'Content to append' },
          },
          required: ['filePath', 'content'],
        },
      },
      {
        name: 'rename_file',
        description: 'Renames a file or folder.',
        parameters: {
          type: 'OBJECT',
          properties: {
            oldPath: { type: 'STRING', description: 'Existing file path' },
            newPath: { type: 'STRING', description: 'New file name or destination path' },
          },
          required: ['oldPath', 'newPath'],
        },
      },
      {
        name: 'get_file_info',
        description: 'Gets size, creation date, and metadata for a file or folder.',
        parameters: {
          type: 'OBJECT',
          properties: {
            filePath: { type: 'STRING', description: 'File path to inspect' },
          },
          required: ['filePath'],
        },
      },

      // 15. Extended Browser
      {
        name: 'browser_search',
        description: 'Performs a search on Google, YouTube, or GitHub in the web browser.',
        parameters: {
          type: 'OBJECT',
          properties: {
            query: { type: 'STRING', description: 'Search query' },
            engine: { type: 'STRING', description: 'Search engine: "google", "youtube", "github"' },
          },
          required: ['query'],
        },
      },
      {
        name: 'browser_navigate',
        description: 'Navigates to a specific URL in the browser.',
        parameters: {
          type: 'OBJECT',
          properties: {
            url: { type: 'STRING', description: 'Website address to open' },
          },
          required: ['url'],
        },
      },
      {
        name: 'browser_back',
        description: 'Navigates back in browser history.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'browser_forward',
        description: 'Navigates forward in browser history.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'browser_refresh',
        description: 'Refreshes the active browser page.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'browser_new_tab',
        description: 'Opens a new browser tab.',
        parameters: {
          type: 'OBJECT',
          properties: {
            url: { type: 'STRING', description: 'Optional URL for the new tab' },
          },
        },
      },
      {
        name: 'browser_close_tab',
        description: 'Closes the current browser tab.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'browser_get_title',
        description: 'Retrieves the title of the active browser window.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'browser_click',
        description: 'Clicks the active element or at screen coordinates (X, Y) inside the web browser.',
        parameters: {
          type: 'OBJECT',
          properties: {
            x: { type: 'NUMBER', description: 'Optional horizontal coordinate' },
            y: { type: 'NUMBER', description: 'Optional vertical coordinate' },
          },
        },
      },
      {
        name: 'browser_type',
        description: 'Types text into the active browser input field, form, or search bar.',
        parameters: {
          type: 'OBJECT',
          properties: {
            text: { type: 'STRING', description: 'Text to type into browser' },
            pressEnter: { type: 'BOOLEAN', description: 'Whether to press Enter after typing' },
          },
          required: ['text'],
        },
      },

      // 16. Granular Diagnostics & Volume
      {
        name: 'get_cpu_usage',
        description: 'Returns CPU cores, model, and load average.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'get_memory_usage',
        description: 'Returns current RAM usage, total, and available memory.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'get_disk_usage',
        description: 'Returns disk space and free storage on drives.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'get_battery_status',
        description: 'Returns laptop battery percentage and charging status.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'get_network_status',
        description: 'Returns local IP address and network connectivity.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'set_volume',
        description: 'Sets audio volume to a specific percentage (e.g. 50, 70).',
        parameters: {
          type: 'OBJECT',
          properties: {
            level: { type: 'NUMBER', description: 'Volume level from 0 to 100' },
          },
          required: ['level'],
        },
      },
      {
        name: 'increase_volume',
        description: 'Increases computer volume by one step.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'decrease_volume',
        description: 'Decreases computer volume by one step.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'mute',
        description: 'Mutes computer audio.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'unmute',
        description: 'Unmutes computer audio.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'play_media',
        description: 'Plays or resumes media playback.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'pause_media',
        description: 'Pauses active media playback.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'next_media',
        description: 'Skips to next song/video.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'previous_media',
        description: 'Goes to previous song/video.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'keyboard_hotkey',
        description: 'Presses keyboard shortcuts (e.g. "Ctrl+C", "Ctrl+V", "Alt+Tab", "Win+D").',
        parameters: {
          type: 'OBJECT',
          properties: {
            hotkey: { type: 'STRING', description: 'Shortcut combination' },
          },
          required: ['hotkey'],
        },
      },
      {
        name: 'mouse_double_click',
        description: 'Performs a double click at the current cursor position.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'mouse_right_click',
        description: 'Performs a right click at the current cursor position.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'mouse_scroll',
        description: 'Scrolls mouse wheel up or down.',
        parameters: {
          type: 'OBJECT',
          properties: {
            direction: { type: 'STRING', description: '"up" or "down"' },
            clicks: { type: 'NUMBER', description: 'Number of scroll steps (default 3)' },
          },
          required: ['direction'],
        },
      },
      {
        name: 'get_screen_size',
        description: 'Gets screen width and height in pixels.',
        parameters: { type: 'OBJECT', properties: {} },
      },

      // 17. Python Desktop UI Automation & Workflows
      {
        name: 'get_active_window',
        description: 'Gets the currently active foreground Windows application title and process name.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'snap_window',
        description: 'Snaps a window (or active window) to left, right, top, bottom half, or full screen.',
        parameters: {
          type: 'OBJECT',
          properties: {
            target: { type: 'STRING', description: 'Optional app or window title' },
            side: { type: 'STRING', description: '"left", "right", "top", "bottom", or "full"' },
          },
          required: ['side'],
        },
      },
      {
        name: 'mouse_drag',
        description: 'Drags mouse cursor to destination coordinates.',
        parameters: {
          type: 'OBJECT',
          properties: {
            endX: { type: 'NUMBER', description: 'Destination X' },
            endY: { type: 'NUMBER', description: 'Destination Y' },
            startX: { type: 'NUMBER', description: 'Optional Start X' },
            startY: { type: 'NUMBER', description: 'Optional Start Y' },
          },
          required: ['endX', 'endY'],
        },
      },
      {
        name: 'get_mouse_position',
        description: 'Gets current cursor X and Y coordinates.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'read_ui_tree',
        description: 'Inspects visible UI buttons, menus, tabs, and inputs inside an open Windows application.',
        parameters: {
          type: 'OBJECT',
          properties: {
            windowTitle: { type: 'STRING', description: 'Optional window title' },
            maxDepth: { type: 'NUMBER', description: 'Tree depth (default 4)' },
          },
        },
      },
      {
        name: 'click_ui_element',
        description: 'Finds any visible UI button, tab, menu, or field by name and clicks it.',
        parameters: {
          type: 'OBJECT',
          properties: {
            name: { type: 'STRING', description: 'Visible element label to click' },
            windowTitle: { type: 'STRING', description: 'Optional window title' },
            controlType: { type: 'STRING', description: 'Optional control type' },
          },
          required: ['name'],
        },
      },
      {
        name: 'run_automation_workflow',
        description: 'Runs a multi-step chained Python desktop automation sequence.',
        parameters: {
          type: 'OBJECT',
          properties: {
            steps: { type: 'ARRAY', description: 'List of automation steps' },
          },
          required: ['steps'],
        },
      },
      {
        name: 'get_python_agent_status',
        description: 'Checks Python automation engine health and packages.',
        parameters: { type: 'OBJECT', properties: {} },
      },

      // 18. Interactive Companion Games & Chess
      {
        name: 'open_game',
        description: 'Opens Myraa’s built-in interactive Game Arcade or launches a specific game to play together (Chess, Connect Four, Tic-Tac-Toe, Memory Match, 2048, Word Guess, Snake).',
        parameters: {
          type: 'OBJECT',
          properties: {
            game: {
              type: 'STRING',
              description: 'Game ID to open: "lobby", "chess", "connect4", "tictactoe", "memory", "2048", "wordguess", or "snake"',
            },
          },
          required: ['game'],
        },
      },
      {
        name: 'make_chess_move',
        description: 'Validates and stages a spoken chess move on the active interactive Chess board (opens Chess automatically if not open). When confirmed is false/omitted, stages the move and returns an actionId so Myraa can confirm aloud first.',
        parameters: {
          type: 'OBJECT',
          properties: {
            move: {
              type: 'STRING',
              description: 'Natural language chess move or notation (e.g. "knight to f3", "e2 to e4", "Nf3", "O-O")',
            },
            confirmed: {
              type: 'BOOLEAN',
              description: 'Leave false when first staging a spoken move so you ask aloud first; pass true only after user confirmation.',
            },
          },
          required: ['move'],
        },
      },

      // 19. Autonomous Job Search & Auto-Apply
      {
        name: 'auto_apply_jobs',
        description: 'Searches for job listings on LinkedIn, Indeed, Naukri, and Apna, auto-applies with resume PDF attachment, and logs entries into an Excel file (Myraa_Applied_Jobs.xlsx).',
        parameters: {
          type: 'OBJECT',
          properties: {
            keywords: {
              type: 'STRING',
              description: 'Job role or search keywords (e.g. "React Developer", "Python Engineer", "Full Stack")',
            },
            platforms: {
              type: 'ARRAY',
              description: 'List of job portals to search & apply on: "linkedin", "naukri", "indeed", "apna" (defaults to all four)',
              items: { type: 'STRING' },
            },
            location: {
              type: 'STRING',
              description: 'Target location or work type (e.g. "India", "Remote", "Bangalore")',
            },
            resumePath: {
              type: 'STRING',
              description: 'Optional path to candidate resume PDF (e.g. "C:/Users/sumit/Resume.pdf")',
            },
          },
          required: ['keywords'],
        },
      },
      {
        name: 'export_applied_jobs_excel',
        description: 'Generates and opens the Excel sheet (Myraa_Applied_Jobs.xlsx) containing all applied jobs history.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'configure_job_profile',
        description: 'Sets the candidate resume PDF path for automated job applications.',
        parameters: {
          type: 'OBJECT',
          properties: {
            resumePath: {
              type: 'STRING',
              description: 'Absolute path to candidate resume PDF file',
            },
          },
          required: ['resumePath'],
        },
      },
    ];
  }


  /**
   * Executes a tool call requested by Gemini Live
   */
  public async executeTool(call: ToolCall): Promise<ToolResponse> {
    console.log(`[Myraa Desktop] Tool call requested: ${call.name}`, call.args);

    // Visual status indicator in UI
    const toolLabelMap: Record<string, string> = {
      open_app: `Opening ${call.args?.appName || 'application'}...`,
      open_project: `Opening project "${call.args?.projectName || ''}" in ${call.args?.editor || 'VS Code'}...`,
      close_app: `Closing ${call.args?.appName || 'application'}...`,
      open_website: `Opening ${call.args?.url || 'website'}...`,
      openWebsite: `Opening ${call.args?.url || 'website'}...`,
      browser_search: `Searching web for "${call.args?.query || ''}"...`,
      browser_click: 'Clicking in browser...',
      browser_type: `Typing in browser: "${call.args?.text?.slice(0, 20) || ''}"...`,
      search_files: `Searching for "${call.args?.query || 'file'}"...`,
      list_directory: `Listing directory "${call.args?.dirPath || ''}"...`,
      create_folder: `Creating folder "${call.args?.folderPath || ''}"...`,
      create_file: `Creating file "${call.args?.filePath || ''}"...`,
      read_file: `Reading "${call.args?.filePath || ''}"...`,
      write_file: `Writing "${call.args?.filePath || ''}"...`,
      update_file: `Updating file "${call.args?.filePath || ''}"...`,
      delete_file: `Requesting confirmation to delete "${call.args?.filePath || ''}"...`,
      open_whatsapp: 'Opening WhatsApp...',
      prepare_whatsapp_message: `Preparing WhatsApp message for ${call.args?.recipient || ''}...`,
      send_whatsapp_message: `Sending WhatsApp message to ${call.args?.recipient || ''}...`,
      run_command: `Running command: ${call.args?.command || ''}...`,
      elevate_command: `Requesting elevated command: ${call.args?.command || ''}...`,
      auto_apply_jobs: `Searching & auto-applying jobs for "${call.args?.keywords || ''}"...`,
      export_applied_jobs_excel: 'Opening Applied Jobs Excel sheet...',
      configure_job_profile: 'Updating candidate resume profile...',
      get_process_status: `Checking process status...`,

      volume_control: `Adjusting volume (${call.args?.action})...`,
      set_volume: `Setting volume to ${call.args?.level}%...`,
      media_control: `Media playback (${call.args?.action})...`,
      take_screenshot: 'Capturing screen...',
      get_system_status: 'Checking system metrics...',
      get_memory_usage: 'Checking RAM usage...',
      get_cpu_usage: 'Checking CPU cores and load...',
      snap_window: `Snapping ${call.args?.target || 'window'} ${call.args?.side || 'left'}...`,
      get_active_window: 'Reading active window...',
      read_ui_tree: 'Inspecting app UI controls...',
      click_ui_element: `Clicking UI element "${call.args?.name || ''}"...`,
      run_automation_workflow: 'Running multi-step Python automation...',
      get_python_agent_status: 'Checking Python Automation Engine...',
      open_game: `Launching ${call.args?.game || 'Game Arcade'}...`,
      make_chess_move: call.args?.confirmed
        ? `Executing chess move "${call.args?.move || ''}"...`
        : `Staging chess move "${call.args?.move || ''}" for confirmation...`,
      confirm_action: call.args?.confirmed
        ? 'Confirming action...'
        : 'Cancelling staged action...',
    };

    const actionLabel = toolLabelMap[call.name] || `Executing ${call.name}...`;
    this.onActionStatusCallback?.({ tool: call.name, label: actionLabel, active: true });

    let result: Record<string, any> = {};

    try {
      // 1. Built-in Intelligence Tools
      if (call.name === 'searchKnowledge') {
        const query = call.args?.query || '';
        this.onCognitiveEventCallback?.({
          type: 'tool_execution',
          title: 'Knowledge Cortex Retrieval',
          detail: `Retrieving real-time knowledge for: "${query}"`,
        });

        try {
          const resp = await fetch('/api/live-search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query }),
          });
          const data = await resp.json();
          result = { success: true, query, answer: data.result || 'No information found' };
        } catch (err: any) {
          result = { success: false, query, error: err?.message || 'Search failed' };
        }
      } else if (call.name === 'storeCognitiveMemory') {
        const fact = call.args?.fact || '';
        const category = call.args?.category || 'fact';
        if (fact) {
          this.onMemoryStoredCallback?.(fact, category);
          this.onCognitiveEventCallback?.({
            type: 'memory_consolidation',
            title: 'Memory Consolidation',
            detail: `Remembered: "${fact}" (${category})`,
          });
          result = { success: true, storedFact: fact, category, message: 'Memory permanently committed.' };
        } else {
          result = { success: false, message: 'Empty fact provided' };
        }
      } else if (call.name === 'getCurrentTime') {
        const now = new Date();
        result = {
          currentTime: now.toLocaleTimeString(),
          currentDate: now.toLocaleDateString(),
          dayOfWeek: now.toLocaleDateString('en-US', { weekday: 'long' }),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        };
      } else if (call.name === 'exportConversationTranscript') {
        const exportRes = this.onExportTranscriptCallback?.();
        if (exportRes && exportRes.success) {
          this.onCognitiveEventCallback?.({
            type: 'tool_execution',
            title: 'Transcript Export',
            detail: `Exported ${exportRes.count} exchanges into markdown file: ${exportRes.filename}`,
          });
          result = {
            success: true,
            message: `Successfully exported the conversation transcript (${exportRes.count} exchanges) to ${exportRes.filename}.`,
            filename: exportRes.filename,
          };
        } else {
          result = {
            success: false,
            message: 'Unable to export transcript: no active dialogue messages recorded yet.',
          };
        }
      } else if (call.name === 'open_game') {
        const raw = String(call.args?.game || 'lobby').toLowerCase().trim();
        let normalized = 'lobby';
        if (raw.includes('chess') || raw.includes('shatranj')) normalized = 'chess';
        else if (raw.includes('connect') || raw === 'connect4') normalized = 'connect4';
        else if (raw.includes('tic')) normalized = 'tictactoe';
        else if (raw.includes('mem')) normalized = 'memory';
        else if (raw.includes('2048')) normalized = '2048';
        else if (raw.includes('word')) normalized = 'wordguess';
        else if (raw.includes('snake')) normalized = 'snake';

        this.onOpenGameCallback?.(normalized);
        this.onCognitiveEventCallback?.({
          type: 'tool_execution',
          title: 'Game Arcade Launched',
          detail: `Opened interactive game mode: ${normalized}`,
        });
        result = {
          success: true,
          game: normalized,
          message:
            normalized === 'lobby'
              ? 'Opened the interactive Game Arcade with 7 games ready to play!'
              : `Opened ${normalized} in the interactive Game Arcade. Let’s play!`,
        };
      } else if (call.name === 'make_chess_move') {
        const moveText = String(call.args?.move || '').trim();
        const confirmed = Boolean(call.args?.confirmed);
        if (!moveText) {
          result = { success: false, message: 'No chess move specified.' };
        } else if (this.onMakeChessMoveCallback) {
          const moveRes = await this.onMakeChessMoveCallback(
            moveText,
            confirmed ? 'execute' : 'stage'
          );
          this.onCognitiveEventCallback?.({
            type: 'tool_execution',
            title: confirmed ? 'Chess Move Executed' : 'Chess Move Staged for Confirmation',
            detail: `Move "${moveText}" -> ${moveRes.message}`,
          });
          if (!confirmed && moveRes.success && moveRes.actionId) {
            result = {
              success: true,
              status: 'awaiting_confirmation',
              requiresConfirmation: true,
              actionId: moveRes.actionId,
              resolvedMove: moveRes.san,
              spokenDescription: moveRes.spokenDescription,
              move: moveText,
              message: moveRes.message,
            };
          } else {
            result = {
              success: moveRes.success,
              move: moveText,
              resolvedMove: moveRes.san,
              message: moveRes.message,
            };
          }
        } else {
          result = { success: false, message: 'Chess board controller is not mounted yet.' };
        }
      } else if (call.name === 'confirm_action' && this.onConfirmChessMoveCallback) {
        const actionId = String(call.args?.actionId || '').trim();
        const confirmed = Boolean(call.args?.confirmed);
        const chessConfirmRes = await this.onConfirmChessMoveCallback(actionId, confirmed);
        if (chessConfirmRes) {
          this.onCognitiveEventCallback?.({
            type: 'tool_execution',
            title: confirmed ? 'Chess Move Confirmed' : 'Chess Move Cancelled',
            detail: chessConfirmRes.message,
          });
          result = chessConfirmRes;
        } else {
          const client = LocalAgentClient.getInstance();
          result = await client.executeTool('confirm_action', call.args);
        }
      } else {
        // 2. Desktop Windows Tools -> Dispatched to LocalAgentClient
        const client = LocalAgentClient.getInstance();

        // Check if tool name is openWebsite (legacy compatibility)
        const agentToolName = call.name === 'openWebsite' ? 'open_website' : call.name;

        // Try local Windows agent
        const agentResult = await client.executeTool(agentToolName, call.args);

        // If local agent handled it (or reported confirmation required / execution result)
        if (agentResult.success || agentResult.requiresConfirmation) {
          result = agentResult;

          // Update short-term task context for contextual understanding
          if (agentToolName === 'open_app' && call.args?.appName) {
            this.taskContext.currentApplication = call.args.appName;
          } else if (agentToolName === 'open_project' && call.args?.projectName) {
            this.taskContext.currentProject = call.args.projectName;
            this.taskContext.currentApplication = call.args.editor || 'VS Code';
            if (agentResult.data?.path) this.taskContext.currentFolder = agentResult.data.path;
          } else if (agentToolName === 'list_directory' && call.args?.dirPath) {
            this.taskContext.currentFolder = call.args.dirPath;
          } else if (agentToolName === 'create_folder' && call.args?.folderPath) {
            this.taskContext.currentFolder = call.args.folderPath;
          } else if (
            (agentToolName === 'create_file' ||
              agentToolName === 'write_file' ||
              agentToolName === 'read_file' ||
              agentToolName === 'update_file' ||
              agentToolName === 'delete_file') &&
            call.args?.filePath
          ) {
            this.taskContext.currentFile = call.args.filePath;
          } else if (
            (agentToolName === 'prepare_whatsapp_message' || agentToolName === 'send_whatsapp_message') &&
            call.args?.recipient
          ) {
            this.taskContext.currentContact = call.args.recipient;
            this.taskContext.currentTask = 'WhatsApp message';
          } else if (agentToolName === 'run_command' && call.args?.command) {
            this.taskContext.currentTask = call.args.command;
          }
          this.taskContext.lastToolName = agentToolName;
          this.taskContext.lastToolResult = agentResult.message || agentResult;
          this.taskContext.updatedAt = Date.now();

          this.onCognitiveEventCallback?.({
            type: 'tool_execution',
            title: `Desktop Action: ${agentToolName}`,
            detail: agentResult.message || `Executed ${agentToolName} on Windows host.`,
          });
        } else {
          // If local agent is offline and it was a website open, fallback gracefully to browser tab
          if ((call.name === 'open_website' || call.name === 'openWebsite') && typeof window !== 'undefined') {
            let url = call.args?.url || '';
            if (!url.startsWith('http://') && !url.startsWith('https://')) {
              url = `https://${url}`;
            }
            window.open(url, '_blank', 'noopener,noreferrer');
            result = {
              success: true,
              message: `Opened ${url} in a new browser tab.`,
              openedUrl: url,
            };
          } else {
            result = agentResult;
          }
        }
      }
    } catch (err: any) {
      console.error(`[ToolManager] Error executing ${call.name}:`, err);
      result = { success: false, error: err?.message || 'Tool execution failed' };
    } finally {
      // Clear visual status indicator after brief delay
      setTimeout(() => {
        this.onActionStatusCallback?.({ tool: call.name, label: '', active: false });
      }, 1800);
    }

    return {
      id: call.id,
      name: call.name,
      response: result,
    };
  }
}
