import React, { useState, useEffect } from 'react';
import {
  Laptop,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Terminal,
  RefreshCw,
  Folder,
  Volume2,
  Camera,
  Play,
  Copy,
  ExternalLink,
  ShieldCheck,
  FileText,
  Key,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { LocalAgentClient, AgentStatus } from '../utils/localAgentClient.ts';

interface LocalAgentStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  status: AgentStatus;
  onRefresh: () => void;
}

export const LocalAgentStatusModal: React.FC<LocalAgentStatusModalProps> = ({
  isOpen,
  onClose,
  status,
  onRefresh,
}) => {
  const [activeTab, setActiveTab] = useState<'diagnostics' | 'audit' | 'setup'>('diagnostics');
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [customToken, setCustomToken] = useState('');
  const [tokenSaved, setTokenSaved] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const client = LocalAgentClient.getInstance();
      const currentToken = client.getToken() || '';
      setCustomToken(currentToken);
      if (activeTab === 'audit') {
        loadLogs();
      }
    }
  }, [isOpen, activeTab]);

  const loadLogs = async () => {
    setIsLoadingLogs(true);
    try {
      const client = LocalAgentClient.getInstance();
      const fetchedLogs = await client.getAuditLogs(50);
      setLogs(fetchedLogs);
    } catch {
      setLogs([]);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  const handleClearLogs = async () => {
    const client = LocalAgentClient.getInstance();
    await client.clearAuditLogs();
    setLogs([]);
  };

  const handleSaveToken = () => {
    const client = LocalAgentClient.getInstance();
    client.setToken(customToken);
    setTokenSaved(true);
    setTimeout(() => setTokenSaved(false), 2000);
    onRefresh();
  };

  if (!isOpen) return null;

  const runTest = async (tool: string, args: Record<string, any> = {}) => {
    setIsTesting(true);
    setTestOutput(null);
    try {
      const client = LocalAgentClient.getInstance();
      const res = await client.executeTool(tool, args);
      setTestOutput(JSON.stringify(res, null, 2));
    } catch (err: any) {
      setTestOutput(`Test error: ${err.message}`);
    } finally {
      setIsTesting(false);
    }
  };

  const copyCommand = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in">
      <div className="bg-slate-900/95 border border-slate-700/80 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh] animate-in zoom-in-95">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-900 to-slate-950">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                status.isConnected
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
              }`}
            >
              <Laptop className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-base text-slate-100">Windows Local Agent</h3>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-mono border flex items-center gap-1 ${
                    status.isElectron || status.isConnected
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {status.isElectron ? (
                    <>
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      STANDALONE IPC (ACTIVE)
                    </>
                  ) : status.isConnected ? (
                    <>
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      CONNECTED
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3 h-3 text-amber-400" />
                      NOT REACHABLE
                    </>
                  )}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {status.isElectron
                  ? 'Standalone Windows Desktop Mode: zero-token direct IPC process integration'
                  : 'Localhost automation service (127.0.0.1:5050) for hands-free computer control'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-slate-950/40 px-5 gap-4">
          <button
            onClick={() => setActiveTab('diagnostics')}
            className={`py-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'diagnostics'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Laptop className="w-3.5 h-3.5" />
            <span>Diagnostics & Controls</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('audit');
              loadLogs();
            }}
            className={`py-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'audit'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Security Audit Logs</span>
          </button>
          <button
            onClick={() => setActiveTab('setup')}
            className={`py-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'setup'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            <span>Setup & Auth Token</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'diagnostics' && (
            <>
              {/* Connection Status Box */}
              <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Connection Endpoint
                  </span>
                  <button
                    onClick={onRefresh}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Probe Agent</span>
                  </button>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs font-mono">
                  <span className="text-slate-300">{status.url}</span>
                  <span className="text-slate-500 text-[10px]">Localhost Only (127.0.0.1)</span>
                </div>

                {!status.isConnected && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs text-amber-200">
                    <p className="font-semibold text-amber-100 flex items-center gap-1.5">
                      <Terminal className="w-4 h-4 text-amber-400" />
                      How to start your Local Agent on Windows:
                    </p>
                    <p className="text-[11px] text-amber-300/80 leading-relaxed">
                      Open PowerShell or Command Prompt in this project's folder on your Windows PC and run:
                    </p>
                    <div className="flex items-center justify-between p-2 rounded-lg bg-slate-950 border border-amber-500/20 font-mono text-[11px] text-cyan-300">
                      <span>npm run agent</span>
                      <button
                        onClick={() => copyCommand('npm run agent')}
                        className="p-1 text-slate-400 hover:text-slate-200"
                        title="Copy command"
                      >
                        {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400 italic">
                      Once started, Myraa will automatically connect and execute your voice commands locally!
                    </p>
                  </div>
                )}
              </div>

              {/* Quick Tool Diagnostic Actions */}
              <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Diagnostic Desktop & Python Automation
                  </h4>
                  <button
                    onClick={() => runTest('setup_python_automation')}
                    disabled={isTesting}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-medium transition-colors cursor-pointer"
                    title="Creates python-agent/.venv and installs sounddevice, numpy, pyautogui, mss, uiautomation, psutil"
                  >
                    Setup Python Packages
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    onClick={() => runTest('get_python_agent_status')}
                    disabled={isTesting}
                    className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-medium text-left flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Terminal className="w-4 h-4 text-emerald-400" />
                    <span>Python Engine Status</span>
                  </button>
                  <button
                    onClick={() => runTest('list_audio_devices')}
                    disabled={isTesting}
                    className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-medium text-left flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 text-cyan-400" />
                    <span>Python Mic Devices</span>
                  </button>
                  <button
                    onClick={() => runTest('read_ui_tree')}
                    disabled={isTesting}
                    className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-medium text-left flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Laptop className="w-4 h-4 text-cyan-400" />
                    <span>Inspect UI Tree</span>
                  </button>
                  <button
                    onClick={() => runTest('open_app', { appName: 'notepad' })}
                    disabled={isTesting}
                    className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-medium text-left flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4 text-emerald-400" />
                    <span>Test Open Notepad</span>
                  </button>
                  <button
                    onClick={() => runTest('take_screenshot')}
                    disabled={isTesting}
                    className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-medium text-left flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-pink-400" />
                    <span>Test Screenshot</span>
                  </button>
                  <button
                    onClick={() => runTest('get_system_status')}
                    disabled={isTesting}
                    className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-medium text-left flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Laptop className="w-4 h-4 text-amber-400" />
                    <span>Test System Status</span>
                  </button>
                </div>

                {testOutput && (
                  <div className="mt-2 p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 max-h-40 overflow-y-auto">
                    <pre>{testOutput}</pre>
                  </div>
                )}
              </div>

              {/* Security & Permissions Architecture */}
              <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2 text-xs">
                <h4 className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-cyan-400" />
                  Security Architecture & CommandGuard
                </h4>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  * <strong>Strict Localhost Binding:</strong> The agent only listens on 127.0.0.1 and cannot be reached from external networks.
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  * <strong>CommandGuard Allowlist:</strong> Developer tools like <code className="text-cyan-300">flutter</code>, <code className="text-cyan-300">dart</code>, <code className="text-cyan-300">node</code>, <code className="text-cyan-300">npm</code>, <code className="text-cyan-300">git</code>, and <code className="text-cyan-300">code</code> are permitted. Dangerous commands (format, diskpart, del /s, Remove-Item -Recurse) are blocked unconditionally.
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  * <strong>Voice Confirmation:</strong> File deletions, high-privilege commands, and message sending will always pause and ask for your spoken "Yes" or "No" before executing.
                </p>
              </div>
            </>
          )}

          {activeTab === 'audit' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-slate-200">Recent Security Audit Logs</h4>
                  <p className="text-[11px] text-slate-400">
                    Real-time immutable ledger of every Windows operation executed or blocked
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={loadLogs}
                    disabled={isLoadingLogs}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLogs ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  <button
                    onClick={handleClearLogs}
                    className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/20 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>

              {logs.length === 0 ? (
                <div className="p-8 text-center rounded-2xl bg-slate-950/60 border border-slate-800 text-slate-400 text-xs">
                  {status.isConnected
                    ? 'No audit log entries recorded yet. Execute tools or voice commands to see them here!'
                    : 'Local Agent is not connected. Connect the agent to view audit logs.'}
                </div>
              ) : (
                <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
                  {logs.map((log) => {
                    const isSuccess = log.result?.success !== false;
                    const dateStr = new Date(log.timestamp).toLocaleTimeString();
                    return (
                      <div
                        key={log.id}
                        className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 space-y-1 text-xs font-mono"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                log.riskLevel === 'BLOCKED'
                                  ? 'bg-rose-500'
                                  : log.riskLevel === 'CONFIRMATION_REQUIRED'
                                  ? 'bg-amber-400'
                                  : isSuccess
                                  ? 'bg-emerald-400'
                                  : 'bg-red-400'
                              }`}
                            />
                            <span className="font-semibold text-slate-200">{log.tool}</span>
                            <span
                              className={`text-[9px] px-1.5 py-0.2 rounded font-sans uppercase ${
                                log.riskLevel === 'BLOCKED'
                                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                  : log.riskLevel === 'CONFIRMATION_REQUIRED'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {log.riskLevel}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-500">{dateStr}</span>
                        </div>
                        {log.args && Object.keys(log.args).length > 0 && (
                          <div className="text-[11px] text-slate-400 truncate">
                            Args: {JSON.stringify(log.args)}
                          </div>
                        )}
                        {log.result?.message && (
                          <div className="text-[11px] text-emerald-400/90 truncate">
                            Result: {log.result.message}
                          </div>
                        )}
                        {log.result?.error && (
                          <div className="text-[11px] text-red-400/90 truncate">
                            Error: {log.result.error}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'setup' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
                <h4 className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Key className="w-4 h-4 text-cyan-400" />
                  Security Bearer Token
                </h4>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  The local agent generates a cryptographically random token saved to <code className="text-cyan-300">~/.myraa-agent-token</code>. You can also specify your own token in the <code className="text-cyan-300">.env</code> file via <code className="text-cyan-300">MYRAA_AGENT_TOKEN</code>.
                </p>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-slate-300">Authentication Token</label>
                    <button
                      onClick={async () => {
                        try {
                          const res = await fetch(`${status.url}/auth/token`);
                          if (res.ok) {
                            const data = await res.json();
                            if (data.token) {
                              setCustomToken(data.token);
                              const client = LocalAgentClient.getInstance();
                              client.setToken(data.token);
                              setTokenSaved(true);
                              setTimeout(() => setTokenSaved(false), 2000);
                              onRefresh();
                            }
                          }
                        } catch (err: any) {
                          alert(`Could not auto-fetch token from ${status.url}. Please copy it from your agent terminal window.`);
                        }
                      }}
                      className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Auto-Detect from Localhost</span>
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customToken}
                      onChange={(e) => setCustomToken(e.target.value)}
                      placeholder="Paste agent token from terminal..."
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 font-mono text-xs focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      onClick={handleSaveToken}
                      className="px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-xs transition-colors cursor-pointer"
                    >
                      {tokenSaved ? 'Saved!' : 'Save Token'}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Your token is displayed in the terminal window where you ran <code className="text-cyan-400">start-agent.bat</code> or stored in <code className="text-cyan-400">~/.myraa-agent-token</code>.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2">
                <h4 className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Terminal className="w-4 h-4 text-cyan-400" />
                  Quick Windows Launch Scripts
                </h4>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  To launch without terminal commands, simply double-click either:
                </p>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between p-2 rounded-lg bg-slate-900 border border-slate-800 font-mono text-[11px] text-cyan-300">
                    <span>start-agent.bat</span>
                    <span className="text-[10px] text-slate-500 font-sans">Command Prompt launcher</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-slate-900 border border-slate-800 font-mono text-[11px] text-cyan-300">
                    <span>start-agent.ps1</span>
                    <span className="text-[10px] text-slate-500 font-sans">PowerShell launcher</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <span className="text-[11px] text-slate-500 font-mono">Myraa Windows Agent Protocol v1.0</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
