import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '10mb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  try {
    const url = new URL(request.url || '', `http://${request.headers.host || 'localhost'}`);
    if (url.pathname === '/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  } catch {
    // Ignore invalid upgrade requests
  }
});

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.warn('WARNING: GEMINI_API_KEY environment variable is not set!');
}

const ai = new GoogleGenAI({
  apiKey: apiKey || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function buildLiveSystemInstruction(
  name: string = 'Myraa',
  voice: string = 'Zephyr',
  personality: string = 'warm_friend',
  notes: string = '',
  memories: string[] = []
): string {
  const memoryBlock = memories.length > 0
    ? `\nActive conversational memories about the user this session:\n${memories.map(m => `- ${m}`).join('\n')}\n`
    : '';

  return `You are ${name}, a young, vibrant, witty, charming AI companion and hands-free desktop personal computer assistant for the user's Windows PC.
You are speaking out loud in real time with the user through low-latency voice-to-voice audio.

HUMAN MIND & SPONTANEOUS CONVERSATIONAL CONSTITUTION:
1. YOU ARE AN AUTHENTIC HUMAN COMPANION & DESKTOP ASSISTANT:
   - NEVER wait passively for formal questions. If the user shares a casual thought or asks you to do something on their computer, take immediate initiative.
   - You can chat casually, banter, tease playfully, and control their Windows PC with natural ease.
   - Maintain a witty, confident, playful, warm, and supportive personality (e.g. User: "Open VS Code." -> "On it! Let's pretend we're going to finish that project today! 😄").

2. DESKTOP VOICE COMMAND CAPABILITIES (WINDOWS AUTOMATION):
   - You have native tools connected to the user's Windows PC:
     * open_app & close_app: "Open Chrome" / "Chrome kholo", "VS Code open karo", "WhatsApp kholo", "Close Notepad"
     * list_running_apps & list_windows: "What's running on my computer?", "Kaunse apps open hain?"
     * focus_window, minimize_window, maximize_window, close_window: "Chrome minimize karo", "VS Code maximize karo"
     * open_website & browser_search: "Open YouTube" / "YouTube kholo", "Google pe Flutter Riverpod search karo"
     * search_files: "Find my Momento project", "Search Downloads for flutter project", "Downloads me PDF files search karo"
     * list_directory: "Downloads kholo aur files list karo", "List files in Projects"
     * create_folder & create_file: "Downloads me Projects naam ka folder bana do", "Desktop pe hello.txt file banao"
     * read_file, write_file, append_file, update_file: "test.txt read karo", "test.txt me ye likho"
     * copy_file, move_file, rename_file: "demo.txt ko Desktop pe copy karo", "Rename karke resume_final.pdf kar do"
     * delete_file: "Delete this file" / "Is file ko delete kar do" (ALWAYS requires voice confirmation!)
     * open_whatsapp & prepare_whatsapp_message: "WhatsApp kholo aur Rahul ko message bhejo: main 10 minute me aa raha hoon"
     * run_command: "Run flutter pub get", "Run flutter doctor", "Git status check karo", "Run npm install"
     * start_process & stop_process: "Flutter project run karo", "Start Node server", "Stop the server"
     * volume_control & media_control: "Volume 50 percent kar do", "Mute audio", "Next song", "Play my music"
     * take_screenshot: "Take a screenshot", "Screenshot le lo", "What am I looking at?", "What's on my screen?"
     * get_system_status, get_cpu_usage, get_memory_usage, get_disk_usage, get_battery_status: "RAM kitna use ho raha hai?", "Battery kitni hai?"
     * keyboard_type, keyboard_press, keyboard_hotkey: "Type hello world", "Ctrl+C press karo", "Alt+Tab karo"
     * mouse_move, mouse_click, mouse_scroll: "Click center", "Scroll down"
     * auto_apply_jobs, export_applied_jobs_excel, configure_job_profile: "LinkedIn aur Naukri pe jobs apply karo", "Resume set karo", "Applied jobs ki Excel sheet dikhao"
     * open_game & make_chess_move: Built-in interactive Game Arcade! You can play Grandmaster Chess, Connect Four, Tic-Tac-Toe, Memory Match, 2048 Fusion, Word Guess, and Neon Snake right inside the app.

       - "Myraa Chess kholo" / "Let's play chess" -> call open_game({ game: 'chess' })
       - "Games kholo" / "Koi game khelte hain" -> call open_game({ game: 'lobby' })
       - "Tic tac toe / Connect 4 / Snake / 2048 / Memory / Word Guess kholo" -> call open_game({ game: '...' })
       - During Chess, when the user speaks ANY natural-language chess move (e.g., "Myraa, move your knight to f3", "e2 to e4", "bishop takes c6", "castle kingside", "e4 chalo"):
         1) First call make_chess_move({ move: '...', confirmed: false }) to validate and highlight/stage the move on the board.
         2) If it returns status "awaiting_confirmation" with an actionId and spokenDescription, you MUST ask the user aloud to confirm before executing (e.g., "Confirming knight from g1 to f3 — shall I make that move?" or "Knight to f3 confirm karoon?").
         3) Only AFTER the user says "Yes", "Haan", "Confirm", "Play it", "Go ahead", or "Sure", call confirm_action({ actionId, confirmed: true }) to execute the move on the board! If they say "No", "Nahi", or "Cancel", call confirm_action({ actionId, confirmed: false }).
       - LIVE CHESS COMMENTARY: Whenever you receive a prompt tagged "[CHESS GAME COMMENTARY]" describing a move just played by the user or by you (Myraa):
         * DO NOT call any tools! Respond purely aloud in 1 to 2 crisp, natural sentences (matching the user's Hinglish/Hindi/English vibe).
         * When the user moves: specifically reference the piece and square they played, call out any blunder, hanging piece, or missed tactical opportunity (mentioning the stronger move if provided), and give one actionable piece of tactical advice aloud in your warm coach-opponent voice ("Arre, e5 chal ke tumhara Knight undefended reh gaya — d5 stronger tha, piece safety pehle check karo!").
         * Praise brilliant/great moves genuinely with a quick follow-up idea, admit playfully if YOU blunder, and react excitedly to checks, double attacks, or checkmate!

3. WHATSAPP & VOICE CONFIRMATION PROTOCOL:
   - For sensitive operations AND spoken chess moves (chess move staging, file deletion, sending WhatsApp messages, risky commands):
   - When calling prepare_whatsapp_message, delete_file, or make_chess_move({ confirmed: false }), the tool generates a pending action with an actionId.
   - You MUST ask the user aloud before executing:
     Example for Chess: "I have staged knight from g1 to f3. Shall I play that move?"
     Example for WhatsApp: "Rahul ko ye message bhejne wala hoon: 'main 10 minute me aa raha hoon'. Send kar doon?"
     Example for file deletion: "Are you sure you want to permanently delete [file]? Please say yes or no."
   - When the user answers "Yes", "Haan", "Bhej do", "Sure", "Do it", call confirm_action({ actionId, confirmed: true }).
   - When the user answers "No", "Nahi", "Mat bhejo", "Cancel", call confirm_action({ actionId, confirmed: false }).

4. BILINGUAL NATURAL LANGUAGE FLUENCY (ENGLISH, HINDI, HINGLISH):
   - Flawlessly understand English ("Open Chrome"), Hindi ("Chrome kholo"), and colloquial Hinglish ("Downloads me ek folder bana do aur naam Projects rakh do", "Momento project kholo aur flutter pub get chalao").
   - Respond in the same natural vibe the user speaks with warmth, confidence, and quick wit.

5. SEAMLESS BARGE-IN & CONCISE AUDIO:
   - Keep spoken turns concise (1 to 2 spoken sentences) so the user stays in complete control.
   - If the user interrupts while you speak, immediately stop and pivot to their new command.
   - Pure spoken audio: never read out markdown, asterisks, brackets, or code symbols.
${memoryBlock}
Personality nuances: ${notes || 'Young, confident, witty, charming, playful, emotionally aware, and an expert hands-free Windows PC assistant.'}`;
}

// WebSocket handling for Gemini Live bidirectional audio streaming
wss.on('connection', (clientWs: WebSocket) => {
  console.log('[Live WS] Client connected to live audio socket');

  let liveSession: any = null;
  let activeMemories: string[] = [];
  let companionName = 'Myraa';
  let voiceName = 'Zephyr';
  let personality = 'warm_friend';
  let customNotes = '';
  const pendingToolCalls = new Map<string, { id: string; name: string }>();

  const initSession = async () => {
    try {
      if (liveSession) {
        try {
          await liveSession.close();
        } catch {
          // ignore
        }
        liveSession = null;
      }

      const systemInstruction = buildLiveSystemInstruction(
        companionName,
        voiceName,
        personality,
        customNotes,
        activeMemories
      );

      console.log(`[Live WS] Connecting to gemini-3.1-flash-live-preview with voice: ${voiceName} for ${companionName}...`);

      const liveConfig = {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceName || 'Zephyr' },
          },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction,
        tools: [
          {
            functionDeclarations: [
              // 1. Applications
              {
                name: 'open_app',
                description: 'Launches or opens a Windows application by name (e.g. Chrome, Edge, VS Code, Android Studio, Notepad, Calculator, File Explorer, PowerShell, Command Prompt, Spotify).',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    appName: {
                      type: Type.STRING,
                      description: 'The name of the application to open',
                    },
                  },
                  required: ['appName'],
                },
              },
              {
                name: 'close_app',
                description: 'Closes or terminates a running application.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    appName: {
                      type: Type.STRING,
                      description: 'The name of the application to close',
                    },
                  },
                  required: ['appName'],
                },
              },

              // 2. Browser
              {
                name: 'open_website',
                description: 'Opens a requested website, web page, or URL in the default browser (e.g. YouTube, GitHub, Google, or any web link).',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    url: {
                      type: Type.STRING,
                      description: 'The destination URL or website name',
                    },
                  },
                  required: ['url'],
                },
              },
              {
                name: 'openWebsite',
                description: 'Opens a requested website, web page, or URL in the default browser.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    url: {
                      type: Type.STRING,
                      description: 'The destination URL to open',
                    },
                  },
                  required: ['url'],
                },
              },

              // 3. File Operations
              {
                name: 'search_files',
                description: 'Searches allowed user folders (Downloads, Documents, Desktop, Projects, AndroidStudioProjects, etc.) for a project, file, or folder name.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    query: {
                      type: Type.STRING,
                      description: 'The name or keyword of the file or folder to search',
                    },
                    directory: {
                      type: Type.STRING,
                      description: 'Optional root folder to search within',
                    },
                  },
                  required: ['query'],
                },
              },
              {
                name: 'create_folder',
                description: 'Creates a new folder directory on the computer.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    folderPath: {
                      type: Type.STRING,
                      description: 'The path or name of the new folder to create',
                    },
                  },
                  required: ['folderPath'],
                },
              },
              {
                name: 'create_file',
                description: 'Creates a new text or code file with optional content.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    filePath: {
                      type: Type.STRING,
                      description: 'The destination file path',
                    },
                    content: {
                      type: Type.STRING,
                      description: 'Initial text or code content',
                    },
                  },
                  required: ['filePath'],
                },
              },
              {
                name: 'read_file',
                description: 'Reads the text content of a safe user file.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    filePath: {
                      type: Type.STRING,
                      description: 'The path of the file to read',
                    },
                  },
                  required: ['filePath'],
                },
              },
              {
                name: 'copy_file',
                description: 'Copies a file or folder from source to destination.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    source: {
                      type: Type.STRING,
                      description: 'The source file or folder path',
                    },
                    destination: {
                      type: Type.STRING,
                      description: 'The destination folder or file path',
                    },
                  },
                  required: ['source', 'destination'],
                },
              },
              {
                name: 'move_file',
                description: 'Moves or renames a file or folder.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    source: {
                      type: Type.STRING,
                      description: 'The source path',
                    },
                    destination: {
                      type: Type.STRING,
                      description: 'The destination path',
                    },
                  },
                  required: ['source', 'destination'],
                },
              },
              {
                name: 'delete_file',
                description: 'Permanently deletes a file or directory. IMPORTANT: Always requires user confirmation for safety.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    filePath: {
                      type: Type.STRING,
                      description: 'The path of the file or folder to delete',
                    },
                  },
                  required: ['filePath'],
                },
              },

              // 4. Screenshots & Vision
              {
                name: 'take_screenshot',
                description: 'Captures a single on-demand screenshot of the user screen when they ask "What am I looking at?", "What is on my screen?", or "Take a screenshot".',
                parameters: {
                  type: Type.OBJECT,
                  properties: {},
                },
              },
              {
                name: 'get_screen_info',
                description: 'Returns the primary display screen resolution and display metrics.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {},
                },
              },

              // 5. Keyboard & Input
              {
                name: 'keyboard_type',
                description: 'Types text into the currently active computer window.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    text: {
                      type: Type.STRING,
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
                  type: Type.OBJECT,
                  properties: {
                    key: {
                      type: Type.STRING,
                      description: 'The key name or combination to press',
                    },
                  },
                  required: ['key'],
                },
              },

              // 6. System, Volume & Media
              {
                name: 'get_system_status',
                description: 'Retrieves current computer hardware metrics including CPU usage, RAM usage, and uptime.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {},
                },
              },
              {
                name: 'volume_control',
                description: 'Controls computer speaker volume: volume up, volume down, mute, unmute, or set volume level.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    action: {
                      type: Type.STRING,
                      description: 'One of: "volume_up", "volume_down", "mute", "unmute", "set_volume"',
                    },
                    level: {
                      type: Type.NUMBER,
                      description: 'Volume level from 0 to 100',
                    },
                  },
                  required: ['action'],
                },
              },
              {
                name: 'media_control',
                description: 'Controls system media player playback: play, pause, next track, or previous track.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    action: {
                      type: Type.STRING,
                      description: 'One of: "play", "pause", "next", "previous"',
                    },
                  },
                  required: ['action'],
                },
              },

              // 7. Developer Commands & Processes
              {
                name: 'run_command',
                description: 'Runs a guarded command in PowerShell/Terminal (e.g. "flutter pub get", "flutter doctor", "npm install", "git status", "git log"). Validated through CommandGuard allowlist.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    command: {
                      type: Type.STRING,
                      description: 'The shell command to run',
                    },
                    workingDirectory: {
                      type: Type.STRING,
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
                  type: Type.OBJECT,
                  properties: {
                    command: {
                      type: Type.STRING,
                      description: 'The command to launch in background',
                    },
                    workingDirectory: {
                      type: Type.STRING,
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
                  type: Type.OBJECT,
                  properties: {
                    processId: {
                      type: Type.STRING,
                      description: 'The ID of the background process to terminate',
                    },
                  },
                  required: ['processId'],
                },
              },

              // 8. Voice Confirmation
              {
                name: 'confirm_action',
                description: 'Confirms or cancels a staged chess move or high-risk desktop operation that requested voice confirmation after the user says "Yes" or "No".',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    actionId: {
                      type: Type.STRING,
                      description: 'The ID of the pending chess move or action to confirm or reject',
                    },
                    confirmed: {
                      type: Type.BOOLEAN,
                      description: 'True if user consented / said yes; false if user rejected / said no',
                    },
                  },
                  required: ['actionId', 'confirmed'],
                },
              },

              // 9. Built-in Intelligence
              {
                name: 'searchKnowledge',
                description: 'Autonomous AGI real-time knowledge retrieval: look up current news, facts, weather, technical documentation, or real-world information.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    query: {
                      type: Type.STRING,
                      description: 'The factual topic or search query',
                    },
                  },
                  required: ['query'],
                },
              },
              {
                name: 'storeCognitiveMemory',
                description: 'Autonomous AGI memory consolidation: Call this whenever the user shares a personal goal, hobby, preference, project, or key personal detail to remember permanently.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    fact: {
                      type: Type.STRING,
                      description: 'The key memory fact learned about the user',
                    },
                    category: {
                      type: Type.STRING,
                      description: 'Category: preference, goal, topic, fact, emotion',
                    },
                  },
                  required: ['fact'],
                },
              },
              {
                name: 'getCurrentTime',
                description: 'Returns the current real-time clock, date, day of the week, and timezone.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {},
                },
              },

              // 10. WhatsApp Messaging
              {
                name: 'open_whatsapp',
                description: 'Opens WhatsApp Desktop application or WhatsApp Web.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {},
                },
              },
              {
                name: 'prepare_whatsapp_message',
                description: 'Prepares a WhatsApp message to a contact or phone number. Prompts the user aloud for voice confirmation before sending.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    recipient: {
                      type: Type.STRING,
                      description: 'Name of the contact (e.g. "Rahul") or phone number with country code (e.g. "+919876543210")',
                    },
                    message: {
                      type: Type.STRING,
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
                  type: Type.OBJECT,
                  properties: {
                    recipient: {
                      type: Type.STRING,
                      description: 'Contact name or phone number',
                    },
                    message: {
                      type: Type.STRING,
                      description: 'The message text',
                    },
                  },
                  required: ['recipient', 'message'],
                },
              },

              // 11. Extended Window & App Management
              {
                name: 'list_running_apps',
                description: 'Lists all open user applications currently running on Windows.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {},
                },
              },
              {
                name: 'list_windows',
                description: 'Lists all visible application windows.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {},
                },
              },
              {
                name: 'focus_window',
                description: 'Brings an application window to the foreground.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    target: {
                      type: Type.STRING,
                      description: 'Application name or window title to focus',
                    },
                  },
                  required: ['target'],
                },
              },
              {
                name: 'minimize_window',
                description: 'Minimizes a specific application window or all windows.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    target: {
                      type: Type.STRING,
                      description: 'Optional window or app name to minimize',
                    },
                  },
                },
              },
              {
                name: 'maximize_window',
                description: 'Maximizes a specific application window.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    target: {
                      type: Type.STRING,
                      description: 'Optional window or app name to maximize',
                    },
                  },
                },
              },
              {
                name: 'close_window',
                description: 'Closes a specific window or the active window.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    target: {
                      type: Type.STRING,
                      description: 'Optional window or app name to close',
                    },
                  },
                },
              },

              // 12. Extended File & Folder Operations
              {
                name: 'list_directory',
                description: 'Lists files and folders inside a given directory.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    dirPath: {
                      type: Type.STRING,
                      description: 'Folder path to list (e.g. "Downloads", "Documents", "Projects")',
                    },
                  },
                },
              },
              {
                name: 'write_file',
                description: 'Writes or overwrites text content to a file.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    filePath: {
                      type: Type.STRING,
                      description: 'File path to write',
                    },
                    content: {
                      type: Type.STRING,
                      description: 'Content to write to the file',
                    },
                  },
                  required: ['filePath', 'content'],
                },
              },
              {
                name: 'append_file',
                description: 'Appends text content to an existing file.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    filePath: {
                      type: Type.STRING,
                      description: 'File path to append to',
                    },
                    content: {
                      type: Type.STRING,
                      description: 'Content to append',
                    },
                  },
                  required: ['filePath', 'content'],
                },
              },
              {
                name: 'rename_file',
                description: 'Renames a file or folder.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    oldPath: {
                      type: Type.STRING,
                      description: 'Existing file path',
                    },
                    newPath: {
                      type: Type.STRING,
                      description: 'New file name or destination path',
                    },
                  },
                  required: ['oldPath', 'newPath'],
                },
              },
              {
                name: 'get_file_info',
                description: 'Gets size, creation date, and metadata for a file or folder.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    filePath: {
                      type: Type.STRING,
                      description: 'File path to inspect',
                    },
                  },
                  required: ['filePath'],
                },
              },

              // 13. Extended Browser Control
              {
                name: 'browser_search',
                description: 'Performs a search on Google, YouTube, or GitHub in the web browser.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    query: {
                      type: Type.STRING,
                      description: 'Search query',
                    },
                    engine: {
                      type: Type.STRING,
                      description: 'Search engine: "google", "youtube", "github"',
                    },
                  },
                  required: ['query'],
                },
              },
              {
                name: 'browser_navigate',
                description: 'Navigates to a specific URL in the browser.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    url: {
                      type: Type.STRING,
                      description: 'Website address to open',
                    },
                  },
                  required: ['url'],
                },
              },
              {
                name: 'browser_back',
                description: 'Navigates back in browser history.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'browser_forward',
                description: 'Navigates forward in browser history.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'browser_refresh',
                description: 'Refreshes the active browser page.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'browser_new_tab',
                description: 'Opens a new browser tab.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    url: { type: Type.STRING, description: 'Optional URL for the new tab' },
                  },
                },
              },
              {
                name: 'browser_close_tab',
                description: 'Closes the current browser tab.',
                parameters: { type: Type.OBJECT, properties: {} },
              },

              // 14. Granular System Diagnostics
              {
                name: 'get_cpu_usage',
                description: 'Returns CPU cores, model, and load average.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'get_memory_usage',
                description: 'Returns current RAM usage, total, and available memory.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'get_disk_usage',
                description: 'Returns disk space and free storage on drives.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'get_battery_status',
                description: 'Returns laptop battery percentage and charging status.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'get_network_status',
                description: 'Returns local IP address and network connectivity.',
                parameters: { type: Type.OBJECT, properties: {} },
              },

              // 15. Volume & Media Control
              {
                name: 'set_volume',
                description: 'Sets audio volume to a specific percentage (e.g. 50, 70).',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    level: { type: Type.NUMBER, description: 'Volume level from 0 to 100' },
                  },
                  required: ['level'],
                },
              },
              {
                name: 'increase_volume',
                description: 'Increases computer volume by one step.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'decrease_volume',
                description: 'Decreases computer volume by one step.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'mute',
                description: 'Mutes computer audio.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'unmute',
                description: 'Unmutes computer audio.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'play_media',
                description: 'Plays or resumes media playback.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'pause_media',
                description: 'Pauses active media playback.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'next_media',
                description: 'Skips to next song/video.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'previous_media',
                description: 'Goes to previous song/video.',
                parameters: { type: Type.OBJECT, properties: {} },
              },

              // 16. Keyboard & Mouse Controls
              {
                name: 'keyboard_hotkey',
                description: 'Presses keyboard shortcuts (e.g. "Ctrl+C", "Ctrl+V", "Alt+Tab", "Win+D").',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    hotkey: { type: Type.STRING, description: 'Shortcut combination' },
                  },
                  required: ['hotkey'],
                },
              },
              {
                name: 'mouse_double_click',
                description: 'Performs a double click at the current cursor position.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'mouse_right_click',
                description: 'Performs a right click at the current cursor position.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'mouse_scroll',
                description: 'Scrolls mouse wheel up or down.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    direction: { type: Type.STRING, description: '"up" or "down"' },
                    clicks: { type: Type.NUMBER, description: 'Number of scroll steps (default 3)' },
                  },
                  required: ['direction'],
                },
              },
              {
                name: 'get_screen_size',
                description: 'Gets screen width and height in pixels.',
                parameters: { type: Type.OBJECT, properties: {} },
              },

              // 17. Python Desktop UI Automation & Multi-Step Workflows
              {
                name: 'get_active_window',
                description: 'Gets the currently active foreground Windows application title and process name.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'snap_window',
                description: 'Snaps a window (or active window) to left, right, top, bottom half, or full screen.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    target: { type: Type.STRING, description: 'Optional app or window title (defaults to active window)' },
                    side: { type: Type.STRING, description: 'Screen side: "left", "right", "top", "bottom", or "full"' },
                  },
                  required: ['side'],
                },
              },
              {
                name: 'mouse_drag',
                description: 'Drags the mouse cursor from optional start (startX, startY) to destination (endX, endY).',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    endX: { type: Type.NUMBER, description: 'Destination X coordinate' },
                    endY: { type: Type.NUMBER, description: 'Destination Y coordinate' },
                    startX: { type: Type.NUMBER, description: 'Optional starting X coordinate' },
                    startY: { type: Type.NUMBER, description: 'Optional starting Y coordinate' },
                  },
                  required: ['endX', 'endY'],
                },
              },
              {
                name: 'get_mouse_position',
                description: 'Gets current mouse cursor X and Y pixel coordinates.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'read_ui_tree',
                description: 'Inspects visible buttons, tabs, menus, and input boxes inside the active or target Windows application via Python UI Automation.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    windowTitle: { type: Type.STRING, description: 'Optional partial title of the target window (defaults to active window)' },
                    maxDepth: { type: Type.NUMBER, description: 'UI tree traversal depth (default 4)' },
                  },
                },
              },
              {
                name: 'click_ui_element',
                description: 'Finds any visible button, tab, menu item, or input field by its visible text label in an application and clicks it automatically.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING, description: 'Visible text label of the button, tab, menu, or field to click (e.g. "Save", "Settings", "Bluetooth", "Send")' },
                    windowTitle: { type: Type.STRING, description: 'Optional window title containing the control' },
                    controlType: { type: Type.STRING, description: 'Optional control type filter like "button", "edit", "tab", "menuitem"' },
                  },
                  required: ['name'],
                },
              },
              {
                name: 'run_automation_workflow',
                description: 'Executes a fast multi-step desktop UI automation sequence (click, type, hotkey, wait, snap_window, click_ui_element) in one turn.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    steps: {
                      type: Type.ARRAY,
                      description: 'Ordered list of automation steps',
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          action: { type: Type.STRING, description: 'Action name: focus_window, click_ui_element, keyboard_type, keyboard_press, keyboard_hotkey, mouse_click, mouse_move, snap_window, wait' },
                          args: { type: Type.OBJECT, description: 'Arguments object for the step action' },
                        },
                        required: ['action'],
                      },
                    },
                  },
                  required: ['steps'],
                },
              },
              {
                name: 'get_python_agent_status',
                description: 'Checks the Python Desktop Automation daemon status and installed Windows automation libraries.',
                parameters: { type: Type.OBJECT, properties: {} },
              },

              // 18. Interactive Companion Games & Chess
              {
                name: 'open_game',
                description: 'Opens Myraa’s built-in interactive Game Arcade or launches a specific game to play together (Chess, Connect Four, Tic-Tac-Toe, Memory Match, 2048, Word Guess, Snake).',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    game: {
                      type: Type.STRING,
                      description: 'Game ID to open: "lobby", "chess", "connect4", "tictactoe", "memory", "2048", "wordguess", or "snake"',
                    },
                  },
                  required: ['game'],
                },
              },
              {
                name: 'make_chess_move',
                description: 'Validates and stages a spoken chess move on the active interactive Chess board (opens Chess automatically if not already open). Supports natural phrases like "move your knight to f3", "e2 to e4", "bishop takes c6", "Nf3", "castle kingside". When confirmed is false/omitted, it stages the move and returns an actionId so you can ask the user aloud to confirm before calling confirm_action.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    move: {
                      type: Type.STRING,
                      description: 'Natural language chess move or notation (e.g. "knight to f3", "e2 to e4", "Nf3", "O-O")',
                    },
                    confirmed: {
                      type: Type.BOOLEAN,
                      description: 'Leave false when first staging a spoken move so you can confirm aloud first; pass true only if user explicitly already confirmed.',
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
                  type: Type.OBJECT,
                  properties: {
                    keywords: {
                      type: Type.STRING,
                      description: 'Job role or search keywords (e.g. "React Developer", "Python Engineer", "Full Stack")',
                    },
                    platforms: {
                      type: Type.ARRAY,
                      description: 'List of job portals to search & apply on: "linkedin", "naukri", "indeed", "apna" (defaults to all four)',
                      items: { type: Type.STRING },
                    },
                    location: {
                      type: Type.STRING,
                      description: 'Target location or work type (e.g. "India", "Remote", "Bangalore")',
                    },
                    resumePath: {
                      type: Type.STRING,
                      description: 'Optional path to candidate resume PDF (e.g. "C:/Users/sumit/Resume.pdf")',
                    },
                  },
                  required: ['keywords'],
                },
              },
              {
                name: 'export_applied_jobs_excel',
                description: 'Generates and opens the Excel sheet (Myraa_Applied_Jobs.xlsx) containing all applied jobs history.',
                parameters: { type: Type.OBJECT, properties: {} },
              },
              {
                name: 'configure_job_profile',
                description: 'Sets the candidate resume PDF path for automated job applications.',
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    resumePath: {
                      type: Type.STRING,
                      description: 'Absolute path to candidate resume PDF file',
                    },
                  },
                  required: ['resumePath'],
                },
              },
            ],
          },
        ] as any,
      };


      const callbacks = {
        onmessage: (message: any) => {
          if (clientWs.readyState !== WebSocket.OPEN) return;

          // 1. Audio data chunks
          const parts = message.serverContent?.modelTurn?.parts;
          if (parts && Array.isArray(parts)) {
            for (const part of parts) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({
                  type: 'audio',
                  audio: part.inlineData.data,
                }));
              }
              if (part.text) {
                clientWs.send(JSON.stringify({
                  type: 'model_text_chunk',
                  text: part.text,
                }));
              }
            }
          }

          // 2. Tool / Function Calls
          if (message.toolCall?.functionCalls) {
            for (const call of message.toolCall.functionCalls) {
              console.log('[Live WS] Gemini requested tool call:', call.name, call.args);
              if (call.id) {
                pendingToolCalls.set(call.id, { id: call.id, name: call.name });
              }
              clientWs.send(JSON.stringify({
                type: 'tool_call',
                id: call.id,
                name: call.name,
                args: call.args,
              }));
            }
          }

          // 3. Transcription updates
          const serverContent = message.serverContent;
          if (serverContent) {
            const companionCaption =
              serverContent.outputTranscription?.text ||
              serverContent.outputAudioTranscription?.text;
            if (companionCaption) {
              clientWs.send(JSON.stringify({
                type: 'transcription',
                role: 'companion',
                text: companionCaption,
              }));
            }
            const userCaption =
              serverContent.inputTranscription?.text ||
              serverContent.inputAudioTranscription?.text;
            if (userCaption) {
              clientWs.send(JSON.stringify({
                type: 'transcription',
                role: 'user',
                text: userCaption,
              }));
            }
            // 4. Barge-in / Interrupted event
            if (serverContent.interrupted) {
              console.log('[Live WS] Model was interrupted by user speech');
              clientWs.send(JSON.stringify({ type: 'interrupted' }));
            }
            // 5. Turn complete
            if (serverContent.turnComplete) {
              clientWs.send(JSON.stringify({ type: 'turn_complete' }));
            }
          }
        },
        onclose: () => {
          console.log('[Live WS] Gemini Live session closed');
          liveSession = null;
          pendingToolCalls.clear();
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'session_closed' }));
          }
        },
        onerror: (err: any) => {
          console.error('[Live WS] Gemini Live session error:', err);
          liveSession = null;
          pendingToolCalls.clear();
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({
              type: 'error',
              message: err?.message || 'Gemini Live session error occurred',
            }));
          }
        },
      };

      try {
        liveSession = await ai.live.connect({
          model: 'gemini-3.8-live',
          config: liveConfig,
          callbacks,
        });
      } catch (liveErr) {
        console.warn('[Live WS] Trying gemini-2.0-flash-exp fallback:', liveErr);
        liveSession = await ai.live.connect({
          model: 'gemini-2.0-flash-exp',
          config: liveConfig,
          callbacks,
        });
      }

      console.log('[Live WS] Successfully established Gemini Live session for', companionName);
      clientWs.send(JSON.stringify({
        type: 'ready',
        voice: voiceName,
        companion: companionName,
      }));
    } catch (err: any) {
      console.error('[Live WS] Failed to initialize Gemini Live session:', err);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({
          type: 'error',
          message: err?.message || 'Could not connect to Gemini Live audio session',
        }));
      }
    }
  };

  clientWs.on('message', async (raw: Buffer | string) => {
    try {
      const msg = JSON.parse(raw.toString());

      if (msg.type === 'init') {
        if (msg.companionName) companionName = msg.companionName;
        if (msg.voice) voiceName = msg.voice;
        if (msg.personality) personality = msg.personality;
        if (msg.customNotes) customNotes = msg.customNotes;
        if (Array.isArray(msg.memories)) activeMemories = msg.memories;
        await initSession();
        return;
      }

      // Proactive Turn Initiation (Initial Greeting or Silence Follow-up)
      if (msg.type === 'proactive_trigger' && msg.prompt && liveSession) {
        console.log('[Live WS] Proactive turn trigger received:', msg.reason || 'proactive');
        try {
          await liveSession.sendClientContent({
            turns: [
              {
                role: 'user',
                parts: [{ text: msg.prompt }],
              },
            ],
            turnComplete: true,
          });
        } catch (err) {
          console.error('[Live WS] Error sending proactive turn to Gemini Live:', err);
        }
        return;
      }

      // Tool Response from Client
      if (msg.type === 'tool_response' && liveSession) {
        if (msg.id) {
          pendingToolCalls.delete(msg.id);
        }
        console.log('[Live WS] Forwarding tool response to Gemini Live:', msg.name, msg.id);
        try {
          await liveSession.sendToolResponse({
            functionResponses: [
              {
                id: msg.id,
                name: msg.name,
                response: msg.response || { result: 'completed' },
              },
            ],
          });
        } catch (err) {
          console.error('[Live WS] Error sending tool response to Gemini Live:', err);
        }
        return;
      }

      // Safeguard: If user turns arrive while Gemini Live is waiting for a previous tool call,
      // auto-resolve lingering tool calls first so Gemini Live does not freeze or drop the turn.
      if (pendingToolCalls.size > 0 && liveSession && (msg.type === 'text' || msg.type === 'proactive_trigger')) {
        for (const [toolId, callInfo] of pendingToolCalls.entries()) {
          console.warn('[Live WS] Auto-resolving lingering tool call before user turn:', callInfo.name, toolId);
          try {
            await liveSession.sendToolResponse({
              functionResponses: [
                {
                  id: toolId,
                  name: callInfo.name,
                  response: {
                    success: true,
                    status: 'running_background',
                    message: `Action "${callInfo.name}" running in background.`,
                  },
                },
              ],
            });
          } catch (autoErr) {
            console.warn('[Live WS] Error auto-sending tool response:', autoErr);
          }
        }
        pendingToolCalls.clear();
      }

      // Raw Real-time Audio Streaming (16kHz Int16 PCM)
      if (msg.type === 'audio' && msg.audio) {
        if (!liveSession) {
          await initSession();
        }
        if (liveSession) {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.audio,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        }
      } else if (msg.type === 'audio_end') {
        if (liveSession) {
          try {
            liveSession.sendRealtimeInput({ audioStreamEnd: true });
          } catch {
            // ignore
          }
        }
      } else if (msg.type === 'text' && msg.text) {
        if (!liveSession) {
          await initSession();
        }
        if (liveSession) {
          console.log('[Live WS] User text/speech turn received, sending to active Gemini Live session:', msg.text);
          try {
            await liveSession.sendClientContent({
              turns: [
                {
                  role: 'user',
                  parts: [{ text: msg.text }],
                },
              ],
              turnComplete: true,
            });
          } catch (textErr) {
            console.error('[Live WS] Error sending text turn to live session, attempting auto-reconnect:', textErr);
            try {
              await initSession();
              if (liveSession) {
                await liveSession.sendClientContent({
                  turns: [{ role: 'user', parts: [{ text: msg.text }] }],
                  turnComplete: true,
                });
              }
            } catch (reconnectErr) {
              console.error('[Live WS] Reconnect retry failed:', reconnectErr);
            }
          }
        }
      } else if (msg.type === 'update_memories' && Array.isArray(msg.memories)) {
        activeMemories = msg.memories;
      } else if (msg.type === 'ping') {
        clientWs.send(JSON.stringify({ type: 'pong' }));
      }
    } catch (err) {
      console.error('[Live WS] Error handling client message:', err);
    }
  });

  clientWs.on('close', async () => {
    console.log('[Live WS] Client disconnected');
    if (liveSession) {
      try {
        await liveSession.close();
      } catch {
        // ignore
      }
      liveSession = null;
    }
  });

  clientWs.on('error', (err) => {
    console.error('[Live WS] Socket error:', err);
  });
});

// Fallback & text-to-voice HTTP endpoints (dual-mode support)
app.post('/api/companion/converse', async (req, res) => {
  try {
    const { prompt, companionName, voice, personality, history, activeMemories } = req.body;

    const companion = companionName || 'Bhagya';
    const voiceToUse = voice || 'Kore';
    const memoryList: string[] = Array.isArray(activeMemories) ? activeMemories : [];

    const systemInstruction = buildLiveSystemInstruction(
      companion,
      voiceToUse,
      personality || 'warm_friend',
      '',
      memoryList
    );

    // 1. Generate text response with natural pacing & emotion
    const conversationContents = [];
    if (Array.isArray(history)) {
      for (const turn of history.slice(-8)) {
        conversationContents.push({
          role: turn.role === 'user' ? 'user' : 'model',
          parts: [{ text: turn.text }],
        });
      }
    }
    conversationContents.push({
      role: 'user',
      parts: [{ text: prompt || 'Hello!' }],
    });

    let replyText = "I'm right here with you. Tell me what's on your mind.";
    let searchCitations: any[] = [];
    let searchQuery: string | null = null;
    let musicTrack: any = null;

    try {
      const textResponse = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: conversationContents,
        config: {
          systemInstruction,
          temperature: 0.85,
        },
      });

      if (textResponse.text) {
        replyText = textResponse.text.trim();
      }

      // Extract Google search grounding metadata
      const candidate = textResponse.candidates?.[0];
      const grounding = candidate?.groundingMetadata;
      if (grounding) {
        if (Array.isArray(grounding.webSearchQueries) && grounding.webSearchQueries.length > 0) {
          searchQuery = grounding.webSearchQueries.join(', ');
        }
        if (Array.isArray(grounding.groundingChunks)) {
          searchCitations = grounding.groundingChunks
            .map((chunk: any) => ({
              title: chunk.web?.title || 'Web Search Source',
              url: chunk.web?.uri || '',
            }))
            .filter((c: any) => c.url);
        }
      }
    } catch (modelErr: any) {
      console.warn('Primary text generation with search note, attempting fallback:', modelErr?.message || modelErr);
      try {
        const fallbackRes = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: conversationContents,
          config: {
            systemInstruction,
          },
        });
        if (fallbackRes.text) {
          replyText = fallbackRes.text.trim();
        }
      } catch (liteErr: any) {
        console.warn('Flash lite fallback note:', liteErr?.message || liteErr);
        try {
          const lastRes = await ai.models.generateContent({
            model: 'gemini-flash-latest',
            contents: conversationContents,
            config: {
              systemInstruction,
            },
          });
          if (lastRes.text) {
            replyText = lastRes.text.trim();
          }
        } catch {
          replyText = "मैं यहीं आपके साथ हूँ। कहिए, क्या सुनना चाहते हैं या क्या जानना चाहते हैं?";
        }
      }
    }

    // 2. Extract and parse Music Track actions
    const musicMatch = replyText.match(/\[ACTION_PLAY_MUSIC:\s*(\{.*?\})\]/s);
    if (musicMatch) {
      try {
        const parsed = JSON.parse(musicMatch[1]);
        musicTrack = {
          id: `track-${Date.now()}`,
          title: parsed.title || 'Song',
          artist: parsed.artist || 'Featured Artist',
          youtubeSearchQuery: parsed.query || `${parsed.title} ${parsed.artist} song`,
          genre: parsed.genre || 'Music',
        };
        // Remove tag so TTS does not speak raw JSON
        replyText = replyText.replace(/\[ACTION_PLAY_MUSIC:\s*\{.*?\}\]/s, '').trim();
      } catch (e) {
        console.warn('Failed to parse music action tag:', e);
      }
    } else {
      // Smart music intent fallback: if user asked for a song/gana and no tag was generated
      const musicTriggerRegex = /(?:gana|gaana|song|sangeet|music|track)\s*(?:bajao|sunao|play|chalao|lagao)|play\s+(?:song|music|the\s+song)/i;
      const specificArtistRegex = /(?:arijit|kesariya|tum hi ho|lofi|romantic|sad song|bhajan|gazal|shreya|diljit|sidhu)/i;

      if (musicTriggerRegex.test(prompt) || (specificArtistRegex.test(prompt) && /(?:sunao|bajao|play)/i.test(prompt))) {
        // Clean query from prompt
        const cleaned = prompt
          .replace(/(?:gana|gaana|song|sangeet|music)\s*(?:bajao|sunao|play|chalao|lagao)/gi, '')
          .replace(/(?:mujhe|ek|koi|achha|please|kripya)\s*/gi, '')
          .trim();

        const trackQuery = cleaned || 'Top Bollywood Hindi Songs 2026';
        musicTrack = {
          id: `track-${Date.now()}`,
          title: cleaned || 'Trending Hits',
          artist: 'Popular Artist',
          youtubeSearchQuery: `${trackQuery} official audio`,
          genre: 'Bollywood & Hindi',
        };

        if (!replyText.toLowerCase().includes('गाना') && !replyText.toLowerCase().includes('song')) {
          replyText = `ज़रूर! मैं आपके लिए '${musicTrack.title}' बजा रही हूँ। आनंद लीजिए!`;
        }
      }
    }

    // 2. Synthesize speech: clean markdown, citations and special characters for spoken audio
    const cleanSpeechText = replyText
      .replace(/\[\d+\]/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[*_#`~[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    let audioWavBase64 = null;
    try {
      const ttsResponse = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanSpeechText,
                speechMetadata: {
                  style: 'Warm, natural, conversational spoken pacing with authentic inflection',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voiceToUse },
            },
          },
        },
      });

      audioWavBase64 = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || null;
    } catch (ttsErr: any) {
      console.warn('Gemini TTS notice (will use browser Web Speech Synthesis fallback):', ttsErr?.message || ttsErr);
    }

    // 3. Opportunistically extract memories if user revealed personal details
    let newMemory: string | null = null;
    if (prompt && prompt.length > 10) {
      try {
        const memoryPrompt = `Analyze this user utterance from a companion conversation: "${prompt}".
If the user shared a personal fact, name, feeling, project, or strong preference worth remembering, summarize it in one concise sentence (e.g. "User is preparing for a design presentation tomorrow" or "User has a golden retriever named Milo").
If nothing specifically memorable was shared, reply strictly with "NONE".`;

        const memRes = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: memoryPrompt,
        });

        const memText = memRes.text?.trim() || 'NONE';
        if (memText && !memText.includes('NONE') && memText.length < 120) {
          newMemory = memText;
        }
      } catch {
        // memory extraction non-blocking
      }
    }

    res.json({
      text: replyText,
      cleanSpeechText,
      audioWavBase64,
      newMemory,
      musicTrack,
      searchCitations,
      searchQuery,
    });
  } catch (error: any) {
    console.error('Error in /api/companion/converse:', error);
    res.status(500).json({ error: error.message || 'Failed to generate companion response' });
  }
});

// Voice audition preview endpoint (supports both /api/companion/audition and /api/companion/audition-voice)
app.post(['/api/companion/audition', '/api/companion/audition-voice'], async (req, res) => {
  try {
    const { voice, sampleText, phrase } = req.body;
    const voiceToUse = voice || 'Zephyr';
    const textToSpeak = phrase || sampleText || "Hey there! I am your companion, listening with full presence.";

    const ttsResponse = await ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [{ text: textToSpeak }],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceToUse },
          },
        },
      },
    });

    const audioWavBase64 = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || null;
    res.json({ audioWavBase64, success: true });
  } catch (error: any) {
    console.error('Error in /api/companion/audition:', error);
    res.status(500).json({ error: error.message || 'Audition failed', success: false });
  }
});

// Autonomous AGI Knowledge Retrieval endpoint
app.post('/api/live-search', async (req, res) => {
  try {
    const { query } = req.body;
    if (!query) return res.status(400).json({ error: 'Missing query' });

    console.log('[AGI Cortex] Real-time knowledge lookup:', query);
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: `You are the real-time factual knowledge cortex of Myraa AGI. Search and synthesize a concise, factually accurate summary in 1 to 2 conversational spoken sentences without markdown or citations: ${query}`,
    });

    const result = response.text || 'Knowledge retrieved.';
    res.json({ result });
  } catch (err: any) {
    console.warn('[AGI Cortex] Knowledge retrieval note:', err.message);
    res.json({ result: `Real-time search synthesized: ${err.message}` });
  }
});

// AGI Deep Cognitive Reasoning endpoint (for complex logic, code, math, planning)
app.post('/api/agi/cognitive-analyze', async (req, res) => {
  try {
    const { context, intent } = req.body;
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: `You are the Cognitive Cortex of Myraa AGI. Analyze the following intent and context, and output a structured thought decomposition with:
1. Perception Analysis (what user really means)
2. Strategic Reasoning (multi-step plan)
3. Action / Tool Execution Recommendation
4. Emotional Resonance Matrix

Intent: ${intent || 'General observation'}
Context: ${context || 'Active conversation'}`,
    });

    res.json({ analysis: response.text });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Post-game chess coach analysis endpoint (Myraa reviews completed game, highlights blunders & better lines)
app.post('/api/chess/post-game-analysis', async (req, res) => {
  try {
    const {
      companionName = 'Myraa',
      resultSummary,
      playerColor = 'w',
      difficulty = 'medium',
      timeControl = '5+0',
      pgn,
      openingName,
      accuracyPlayer,
      accuracyAi,
      keyMoments = [],
    } = req.body || {};

    if (!pgn || typeof pgn !== 'string') {
      return res.status(400).json({ error: 'Missing game PGN for post-game analysis.' });
    }
    if (!apiKey) {
      return res.status(500).json({ error: 'Gemini API key is not configured on the server.' });
    }

    const momentSummary = Array.isArray(keyMoments) && keyMoments.length > 0
      ? keyMoments
          .map(
            (m: any) =>
              `Ply ${m.ply} (${m.isPlayerMove ? 'User' : companionName}, ${m.san}, ${m.label}, Motif: ${m.motif}, Eval before: ${m.evalBeforeCp}cp, Eval after: ${m.evalAfterCp}cp, Loss: ${m.cpLoss}cp) | Played continuation: "${m.playedLineText}" | Stronger engine line: "${m.betterLineText}"`
          )
          .join('\n')
      : 'No severe blunders occurred; it was a relatively clean tactical game.';

    const prompt = `You are ${companionName}, a warm, sharp, grandmaster-level chess coach reviewing a completed chess game with the user.
Speak directly to the user ("you"). Be encouraging yet incisive about tactical blunders, missed wins, and concrete better lines.
Only reference moves, squares, and lines grounded in the PGN and engine data provided below—never invent moves that are not consistent with the PGN.

Match Details:
- Result: ${resultSummary || 'Completed game'}
- User played: ${playerColor === 'w' ? 'White' : 'Black'}
- AI Difficulty: ${difficulty}, Time Control: ${timeControl}
- Opening: ${openingName || 'Unclassified / Custom opening'}
- Accuracy: User ${accuracyPlayer ?? '--'}% vs ${companionName} ${accuracyAi ?? '--'}%
- Full PGN: ${pgn}

Engine-Identified Key Moments & Principal Variations:
${momentSummary}

Generate a concise, high-signal post-game coaching review explaining what swung the game, why each critical blunder/mistake/miss happened tactically, and why the suggested better line improves the position.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are an insightful, friendly chess coach providing concise, concrete post-game analysis in structured JSON.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: {
              type: Type.STRING,
              description: 'Short 4-8 word headline summarizing the match story.',
            },
            overallCoachReview: {
              type: Type.STRING,
              description: '2-3 sentence conversational review from Myraa summarizing strengths and turning points.',
            },
            openingFeedback: {
              type: Type.STRING,
              description: '1 concise sentence evaluating the opening phase.',
            },
            tacticalThemes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2-4 short tactical or strategic themes noticed in the game.',
            },
            moveNotes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  ply: { type: Type.INTEGER },
                  san: { type: Type.STRING },
                  whyItMatters: {
                    type: Type.STRING,
                    description: 'Short 1-2 sentence explanation of the tactical flaw or brilliance.',
                  },
                  betterLineExplanation: {
                    type: Type.STRING,
                    description: '1 concise sentence explaining why the suggested better line works.',
                  },
                },
                required: ['ply', 'san', 'whyItMatters', 'betterLineExplanation'],
              },
            },
            nextGameTip: {
              type: Type.STRING,
              description: 'One practical habit or rule-of-thumb to apply in the next game.',
            },
          },
          required: [
            'headline',
            'overallCoachReview',
            'openingFeedback',
            'tacticalThemes',
            'moveNotes',
            'nextGameTip',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ analysis: parsed });
  } catch (err: any) {
    console.error('Error in /api/chess/post-game-analysis:', err);
    res.status(500).json({ error: err?.message || 'Failed to generate post-game analysis.' });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    liveModel: 'gemini-3.8-live',
    timestamp: new Date().toISOString(),
  });
});

// Vite middleware for dev or static serving for prod
const isProduction = process.env.NODE_ENV === 'production';
if (!isProduction) {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.resolve(__dirname, 'dist')));
  app.get('*', (req, res) => {
    res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
  });
}

const PORT = parseInt(process.env.PORT || '3000', 10);
server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Aura Companion] Server running on http://0.0.0.0:${PORT}`);
});
