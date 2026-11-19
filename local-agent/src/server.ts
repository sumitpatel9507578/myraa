import express from 'express';
import cors from 'cors';
import http from 'node:http';
import os from 'node:os';
import { WebSocketServer, WebSocket } from 'ws';
import { LocalAuthManager } from './auth/localAuth.ts';
import { PermissionManager } from './permissions/permissionManager.ts';
import { AuditLogger } from './security/auditLogger.ts';
import { dispatchToolExecution } from './dispatcher.ts';
import { PythonBridge } from './pythonBridge.ts';
import type { ToolExecutionResult } from './types.ts';

const app = express();
app.use(express.json({ limit: '15mb' }));

// Enable CORS with Chrome Private Network Access (PNA) support
app.use((req, res, next) => {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Myraa-Token');
  res.setHeader('Access-Control-Allow-Credentials', 'true');

  // Handle Chrome Private Network Access preflight check
  if (req.headers['access-control-request-private-network']) {
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// Initialize token on agent startup
const agentToken = LocalAuthManager.initializeToken();

// Public Health endpoint (no auth needed for connection discovery)
app.get('/health', async (req, res) => {
  res.json({
    status: 'ok',
    agent: 'myraa-windows-local-agent',
    version: '1.0.0',
    platform: os.platform(),
    requiresAuth: true,
    pythonEngine: PythonBridge.resolvePythonExecutable() ? 'enabled' : 'unavailable',
    timestamp: new Date().toISOString(),
  });
});

// Local token discovery endpoint: allows Myraa web client to automatically pair
app.get('/auth/token', (req, res) => {
  res.json({
    success: true,
    token: LocalAuthManager.getToken(),
  });
});

// Protected routes below this line
app.use(LocalAuthManager.authMiddleware);

// List pending actions awaiting confirmation
app.get('/pending-actions', (req, res) => {
  res.json({ pending: PermissionManager.listPendingActions() });
});

// Get recent security audit logs
app.get('/audit-logs', (req, res) => {
  const limit = Math.min(100, parseInt(String(req.query.limit || '50'), 10));
  res.json({ logs: AuditLogger.getRecentLogs(limit) });
});

// Clear audit logs on request
app.post('/audit-logs/clear', (req, res) => {
  try {
    const fs = require('node:fs');
    const path = require('node:path');
    const os = require('node:os');
    const logPath = path.join(os.homedir(), '.myraa-audit.log');
    if (fs.existsSync(logPath)) {
      fs.writeFileSync(logPath, '', 'utf-8');
    }
    res.json({ success: true, message: 'Audit logs cleared.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Confirm or cancel a pending action
app.post('/confirm', async (req, res) => {
  const { actionId, confirmed } = req.body;
  if (!actionId) {
    return res.status(400).json({ success: false, error: 'actionId is required.' });
  }

  const action = PermissionManager.resolvePendingAction(actionId);
  if (!action) {
    return res.status(404).json({
      success: false,
      error: 'Action not found or already expired.',
    });
  }

  if (!confirmed) {
    console.log(`[LocalAgent] User cancelled pending action ${actionId} (${action.tool})`);
    return res.json({
      success: true,
      message: `Cancelled ${action.tool} operation as requested.`,
      cancelled: true,
    });
  }

  console.log(`[LocalAgent] User confirmed pending action ${actionId} (${action.tool}). Executing...`);

  // Execute confirmed action
  try {
    const result = await dispatchToolExecution(action.tool, action.args, true);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Main Tool Execution Endpoint
app.post('/execute', async (req, res) => {
  const { tool, args = {} } = req.body;

  if (!tool) {
    return res.status(400).json({ success: false, error: 'tool name is required.' });
  }

  console.log(`[LocalAgent] Received tool execution request: "${tool}"`, args);

  try {
    const result = await dispatchToolExecution(tool, args, false);
    res.json(result);
  } catch (err: any) {
    console.error(`[LocalAgent] Error executing tool "${tool}":`, err);
    res.status(500).json({
      success: false,
      error: err.message || 'Execution error in local agent',
    });
  }
});

// Binds strictly to 127.0.0.1 for maximum local computer security
const PORT = parseInt(process.env.MYRAA_AGENT_PORT || process.env.LOCAL_AGENT_PORT || '5050', 10);
const HOST = '127.0.0.1';

const server = http.createServer(app);

// Real-time authenticated WebSocket stream for Python Hardware Microphone PCM audio
const micWss = new WebSocketServer({ noServer: true });
const micClients = new Set<WebSocket>();

PythonBridge.onMicAudio((payload) => {
  if (micClients.size === 0) return;
  const serialized = JSON.stringify({ type: 'mic_audio', ...payload });
  micClients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  });
});

PythonBridge.onMicError((errPayload) => {
  if (micClients.size === 0) return;
  const serialized = JSON.stringify({ type: 'mic_error', ...errPayload });
  micClients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  });
});

micWss.on('connection', (ws: WebSocket) => {
  micClients.add(ws);
  ws.send(JSON.stringify({ type: 'mic_stream_ready' }));

  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'start_mic') {
        const res = await PythonBridge.startMic(msg.device);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'mic_control', action: 'start', ...res }));
        }
      } else if (msg.type === 'stop_mic') {
        const res = await PythonBridge.stopMic();
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'mic_control', action: 'stop', ...res }));
        }
      }
    } catch {
      // ignore malformed messages
    }
  });

  ws.on('close', () => {
    micClients.delete(ws);
    if (micClients.size === 0) {
      PythonBridge.stopMic().catch(() => {});
    }
  });
});

server.on('upgrade', (req, socket, head) => {
  try {
    const parsedUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    if (parsedUrl.pathname !== '/mic-stream') {
      socket.destroy();
      return;
    }
    const queryToken = parsedUrl.searchParams.get('token');
    const authHeader = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    const activeToken = LocalAuthManager.getToken();
    if (activeToken && queryToken !== activeToken && authHeader !== activeToken) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    micWss.handleUpgrade(req, socket, head, (ws) => {
      micWss.emit('connection', ws, req);
    });
  } catch {
    socket.destroy();
  }
});

server.listen(PORT, HOST, () => {
  const token = LocalAuthManager.getToken();
  console.log('================================================================');
  console.log(`[MYRAA WINDOWS LOCAL AGENT] Active & Listening on http://${HOST}:${PORT}`);
  console.log(`[Security] Bound strictly to localhost (${HOST}). Never exposed publicly.`);
  console.log('----------------------------------------------------------------');
  console.log(`[Security] YOUR AGENT AUTHENTICATION TOKEN:`);
  console.log(`>>> ${token} <<<`);
  console.log('----------------------------------------------------------------');
  console.log(`[Security] Auto-pairing: Enabled for Myraa browser companion.`);
  console.log(`[Audio] Python Mic Stream WebSocket: ws://${HOST}:${PORT}/mic-stream`);
  console.log('================================================================');
  PythonBridge.ensureStarted().then((ok) => {
    console.log(`[PythonBridge] Warm-up status: ${ok ? 'ACTIVE' : 'Fallback (PowerShell)'}`);
  });
});

process.on('SIGINT', async () => {
  await PythonBridge.shutdown();
  process.exit(0);
});
process.on('SIGTERM', async () => {
  await PythonBridge.shutdown();
  process.exit(0);
});
