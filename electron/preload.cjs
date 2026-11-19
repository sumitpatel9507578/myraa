const { contextBridge, ipcRenderer } = require('electron');

/**
 * Preload script exposing secure desktop APIs to the Myraa React Renderer.
 * Zero HTTP token requirements: uses secure Electron IPC.
 */
contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,

  // Tool Execution & Voice Confirmations via direct IPC
  executeTool: (tool, args) => ipcRenderer.invoke('desktop:execute-tool', { tool, args }),
  confirmAction: (actionId, confirmed) => ipcRenderer.invoke('desktop:confirm-action', { actionId, confirmed }),

  // Status & Telemetry
  getStatus: () => ipcRenderer.invoke('desktop:get-status'),
  getAuditLogs: (limit = 50) => ipcRenderer.invoke('desktop:get-audit-logs', limit),
  clearAuditLogs: () => ipcRenderer.invoke('desktop:clear-audit-logs'),

  // Window Controls
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),

  // Windows OS Settings
  getLoginItemSettings: () => ipcRenderer.invoke('desktop:get-login-settings'),
  setLoginItemSettings: (openAtLogin) => ipcRenderer.invoke('desktop:set-login-settings', openAtLogin),

  // Event Listeners from Main Process
  onConfirmationNeeded: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('desktop:confirmation-needed', handler);
    return () => ipcRenderer.removeListener('desktop:confirmation-needed', handler);
  },

  onAgentStatus: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('desktop:agent-status', handler);
    return () => ipcRenderer.removeListener('desktop:agent-status', handler);
  },

  // Python Hardware Microphone Streaming
  startPythonMic: (opts) => ipcRenderer.invoke('desktop:start-python-mic', opts),
  stopPythonMic: () => ipcRenderer.invoke('desktop:stop-python-mic'),
  listAudioDevices: () => ipcRenderer.invoke('desktop:list-audio-devices'),

  onMicAudio: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('desktop:mic-audio', handler);
    return () => ipcRenderer.removeListener('desktop:mic-audio', handler);
  },

  onMicError: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('desktop:mic-error', handler);
    return () => ipcRenderer.removeListener('desktop:mic-error', handler);
  },

  onTrayAction: (callback) => {
    const handler = (_event, action) => callback(action);
    ipcRenderer.on('tray:action', handler);
    return () => ipcRenderer.removeListener('tray:action', handler);
  },
});
