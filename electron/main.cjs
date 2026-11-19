const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage } = require('electron');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

let mainWindow = null;
let tray = null;
let isQuitting = false;
let minimizeToTrayOnClose = true;
let backendProcess = null;
let backendPort = parseInt(process.env.PORT || '3000', 10);

// Windows Tool Dispatcher reference
let toolDispatcher = null;
let auditLogger = null;
let pythonBridge = null;

async function loadToolDispatcher() {
  try {
    // Dynamic import of TypeScript dispatcher via tsx/esm or transpiled module
    const { createRequire } = require('node:module');
    const dispatcherModule = await import('../local-agent/src/dispatcher.ts');
    toolDispatcher = dispatcherModule.dispatchToolExecution;
    const loggerModule = await import('../local-agent/src/security/auditLogger.ts');
    auditLogger = loggerModule.AuditLogger;
    const pyModule = await import('../local-agent/src/pythonBridge.ts');
    pythonBridge = pyModule.PythonBridge;
    pythonBridge.onMicAudio((data) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('desktop:mic-audio', data);
      }
    });
    pythonBridge.onMicError((errData) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('desktop:mic-error', errData);
      }
    });
    pythonBridge.ensureStarted().catch(() => {});
    console.log('[Electron Main] Windows Control Layer + Python Automation Engine loaded directly via IPC.');
  } catch (err) {
    console.warn('[Electron Main] Could not directly import TypeScript dispatcher, using child agent fallback:', err.message);
  }
}

// Check if a local HTTP port is already responding
function checkPortAvailable(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/api/health`, { timeout: 1500 }, (res) => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

// Start backend server if needed
async function ensureBackendRunning() {
  const isRunning = await checkPortAvailable(backendPort);
  if (isRunning) {
    console.log(`[Electron Main] Backend server already running on port ${backendPort}`);
    return;
  }

  console.log(`[Electron Main] Spawning internal Gemini Live backend server on port ${backendPort}...`);
  backendProcess = spawn('npx', ['tsx', 'server.ts'], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, PORT: String(backendPort) },
    shell: true,
    stdio: 'inherit',
  });

  backendProcess.on('error', (err) => {
    console.error('[Electron Main] Failed to spawn backend process:', err);
  });

  // Wait for backend to be ready
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 600));
    const ready = await checkPortAvailable(backendPort);
    if (ready) {
      console.log('[Electron Main] Internal backend is ready & healthy!');
      break;
    }
  }
}

function createMainWindow() {
  const iconPath = path.join(__dirname, 'icon.png');
  let icon = null;
  try {
    icon = nativeImage.createFromPath(iconPath);
  } catch {
    // Fallback if icon cannot be loaded
  }

  mainWindow = new BrowserWindow({
    title: 'Myraa - Real-Time Voice AI Companion',
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#090b10',
    icon: icon || undefined,
    frame: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      backgroundThrottling: false, // Keep voice listening active even if window blurred
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || `http://localhost:${backendPort}`;
  const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production';

  if (isDev) {
    mainWindow.loadURL(devUrl);
  } else {
    // In production, try loading from local backend or dist
    mainWindow.loadURL(`http://localhost:${backendPort}`).catch(() => {
      mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
    });
  }

  mainWindow.on('close', (event) => {
    if (!isQuitting && minimizeToTrayOnClose) {
      event.preventDefault();
      mainWindow.hide();
      if (tray) {
        tray.displayBalloon?.({
          title: 'Myraa is Running in Background',
          content: 'Myraa is still listening hands-free. Click tray icon to open.',
        });
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setupTray() {
  const iconPath = path.join(__dirname, 'icon.png');
  let trayIcon = null;
  try {
    trayIcon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  } catch {
    trayIcon = nativeImage.createEmpty();
  }

  tray = new Tray(trayIcon);
  tray.setToolTip('Myraa - Living Voice AI Companion (Active)');

  const buildContextMenu = () => {
    const loginSettings = app.getLoginItemSettings();
    return Menu.buildFromTemplate([
      {
        label: 'Open Myraa',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          } else {
            createMainWindow();
          }
        },
      },
      { type: 'separator' },
      {
        label: 'Status: Connected (IPC Direct)',
        enabled: false,
      },
      {
        label: 'Start Myraa with Windows',
        type: 'checkbox',
        checked: loginSettings.openAtLogin,
        click: (item) => {
          app.setLoginItemSettings({ openAtLogin: item.checked });
        },
      },
      {
        label: 'Minimize to Tray on Close',
        type: 'checkbox',
        checked: minimizeToTrayOnClose,
        click: (item) => {
          minimizeToTrayOnClose = item.checked;
        },
      },
      { type: 'separator' },
      {
        label: 'Quit Myraa',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
  };

  tray.setContextMenu(buildContextMenu());

  tray.on('double-click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.hide();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    } else {
      createMainWindow();
    }
  });
}

function setupIPC() {
  // 1. Tool execution via direct process-level IPC
  ipcMain.handle('desktop:execute-tool', async (_event, { tool, args }) => {
    console.log(`[IPC] Tool execution requested: ${tool}`, args);
    if (!toolDispatcher) {
      // Fallback: load tool dispatcher if not yet initialized
      await loadToolDispatcher();
    }

    if (toolDispatcher) {
      const result = await toolDispatcher(tool, args, false);
      if (result.requiresConfirmation && result.actionId && mainWindow) {
        mainWindow.webContents.send('desktop:confirmation-needed', {
          actionId: result.actionId,
          prompt: result.confirmationPrompt,
          tool,
        });
      }
      return result;
    }

    // Secondary HTTP fallback
    return {
      success: false,
      error: 'Tool dispatcher is initializing. Please retry in a moment.',
    };
  });

  // 2. Voice confirmation resolution
  ipcMain.handle('desktop:confirm-action', async (_event, { actionId, confirmed }) => {
    console.log(`[IPC] Confirmation resolution: ${actionId} -> ${confirmed}`);
    if (toolDispatcher) {
      return await toolDispatcher('confirm_action', { actionId, confirmed }, true);
    }
    return { success: false, error: 'Tool dispatcher unavailable.' };
  });

  // 3. Status
  ipcMain.handle('desktop:get-status', () => {
    return {
      isConnected: true,
      platform: 'windows',
      version: app.getVersion() || '1.0.0',
      transport: 'Electron IPC (Direct Process)',
      mode: 'desktop_standalone',
      url: 'ipc://local-process',
      lastChecked: Date.now(),
    };
  });

  // 3b. Native Python Hardware Microphone Controls
  ipcMain.handle('desktop:start-python-mic', async (_event, opts = {}) => {
    if (!pythonBridge) await loadToolDispatcher();
    if (pythonBridge) {
      return await pythonBridge.startMic(opts?.device);
    }
    return { success: false, error: 'Python engine is still initializing.' };
  });

  ipcMain.handle('desktop:stop-python-mic', async () => {
    if (pythonBridge) {
      return await pythonBridge.stopMic();
    }
    return { success: true, message: 'Python microphone stopped.' };
  });

  ipcMain.handle('desktop:list-audio-devices', async () => {
    if (!pythonBridge) await loadToolDispatcher();
    if (pythonBridge) {
      return await pythonBridge.listAudioDevices();
    }
    return { success: false, error: 'Python engine is still initializing.' };
  });

  // 4. Audit logs
  ipcMain.handle('desktop:get-audit-logs', async (_event, limit) => {
    if (auditLogger) {
      return auditLogger.getRecentLogs(limit || 50);
    }
    return [];
  });

  ipcMain.handle('desktop:clear-audit-logs', async () => {
    if (auditLogger) {
      auditLogger.clear();
      return true;
    }
    return false;
  });

  // 5. Window controls
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:maximize', () => {
    if (mainWindow?.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow?.maximize();
    }
  });

  ipcMain.handle('window:close', () => {
    if (minimizeToTrayOnClose) {
      mainWindow?.hide();
    } else {
      mainWindow?.close();
    }
  });

  ipcMain.handle('window:is-maximized', () => {
    return mainWindow?.isMaximized() || false;
  });

  // 6. Windows OS Login Item Settings
  ipcMain.handle('desktop:get-login-settings', () => {
    return app.getLoginItemSettings().openAtLogin;
  });

  ipcMain.handle('desktop:set-login-settings', (_event, openAtLogin) => {
    app.setLoginItemSettings({ openAtLogin: Boolean(openAtLogin) });
    return true;
  });
}

// Single instance lock to prevent duplicate Myraa instances
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    setupIPC();
    await loadToolDispatcher();
    await ensureBackendRunning();
    createMainWindow();
    setupTray();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  if (pythonBridge) {
    try {
      pythonBridge.shutdown();
    } catch {
      // ignore
    }
  }
  if (backendProcess) {
    try {
      backendProcess.kill();
    } catch {
      // ignore
    }
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !minimizeToTrayOnClose) {
    app.quit();
  }
});
