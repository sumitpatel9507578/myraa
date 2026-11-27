import React, { useState, useEffect, useRef } from 'react';
import { Monitor, X, ChevronDown, ChevronUp, Eye, EyeOff, Play, Activity, CheckCircle, AlertCircle } from 'lucide-react';
import { localAgentClient } from '../utils/localAgentClient';

interface LiveTaskTheaterProps {
  activeToolName?: string | null;
  activeToolArgs?: Record<string, any> | null;
  isExecuting?: boolean;
  onClose?: () => void;
}

export const LiveTaskTheater: React.FC<LiveTaskTheaterProps> = ({
  activeToolName,
  activeToolArgs,
  isExecuting = false,
  onClose,
}) => {
  const [screenshotBase64, setScreenshotBase64] = useState<string | null>(null);
  const [activeWindow, setActiveWindow] = useState<string>('Windows Desktop');
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [autoShow, setAutoShow] = useState<boolean>(() => {
    return localStorage.getItem('myraa_auto_show_live_theater') !== 'false';
  });
  const [taskHistory, setTaskHistory] = useState<Array<{ id: string; name: string; time: string; status: 'running' | 'done' | 'failed' }>>([]);

  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Sync autoShow setting to localStorage
  const toggleAutoShow = () => {
    const next = !autoShow;
    setAutoShow(next);
    localStorage.setItem('myraa_auto_show_live_theater', String(next));
  };

  // Track task history when activeToolName changes
  useEffect(() => {
    if (activeToolName) {
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setTaskHistory((prev) => [
        { id: Math.random().toString(), name: activeToolName, time: now, status: isExecuting ? 'running' : 'done' },
        ...prev.slice(0, 5),
      ]);
    }
  }, [activeToolName, isExecuting]);

  // Poll screenshot & active window when executing or visible
  useEffect(() => {
    let isMounted = true;

    const fetchFrame = async () => {
      try {
        const shotRes = await localAgentClient.executeTool('take_screenshot', {});
        if (isMounted && shotRes?.success && shotRes.data?.base64) {
          setScreenshotBase64(`data:image/png;base64,${shotRes.data.base64}`);
        }

        const winRes = await localAgentClient.executeTool('get_active_window', {});
        if (isMounted && winRes?.success && winRes.data?.title) {
          setActiveWindow(winRes.data.title);
        }
      } catch (err) {
        // Local agent polling fallback
      }
    };

    if (isExecuting || !isCollapsed) {
      fetchFrame();
      pollTimerRef.current = setInterval(fetchFrame, 1200);
    }

    return () => {
      isMounted = false;
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [isExecuting, isCollapsed]);

  if (!isExecuting && !screenshotBase64 && isCollapsed) {
    return null;
  }

  return (
    <div
      className={`fixed bottom-5 right-5 z-50 transition-all duration-300 shadow-2xl rounded-xl border border-cyan-500/30 bg-slate-900/95 backdrop-blur-md overflow-hidden ${
        isCollapsed ? 'w-72 h-12' : 'w-96 sm:w-[440px] h-[340px]'
      }`}
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-800/80 border-b border-cyan-500/20 select-none">
        <div className="flex items-center gap-2 text-cyan-400 font-medium text-xs sm:text-sm">
          <span className="relative flex h-2.5 w-2.5">
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isExecuting ? 'bg-emerald-400' : 'bg-cyan-400'}`}></span>
            <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${isExecuting ? 'bg-emerald-500' : 'bg-cyan-500'}`}></span>
          </span>
          <Monitor className="w-4 h-4 text-cyan-400" />
          <span className="truncate max-w-[190px] font-semibold text-slate-200">
            {isExecuting ? `Working: ${activeToolName || 'Desktop Task'}` : 'Live Screen View'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={toggleAutoShow}
            title={autoShow ? 'Auto-Show on Tasks: ON' : 'Auto-Show on Tasks: OFF'}
            className={`p-1 rounded text-xs transition ${autoShow ? 'text-cyan-400 hover:bg-cyan-950/50' : 'text-slate-500 hover:bg-slate-800'}`}
          >
            {autoShow ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
          >
            {isCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {onClose && (
            <button onClick={onClose} className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Body (when expanded) */}
      {!isCollapsed && (
        <div className="flex flex-col h-[calc(100%-44px)] p-2.5 space-y-2 overflow-hidden">
          {/* Live Screen Preview */}
          <div className="relative flex-1 bg-black/90 rounded-lg overflow-hidden border border-slate-800 flex items-center justify-center">
            {screenshotBase64 ? (
              <img src={screenshotBase64} alt="Live Desktop Screen" className="w-full h-full object-contain" />
            ) : (
              <div className="flex flex-col items-center gap-2 text-slate-500 text-xs p-4 text-center">
                <Activity className="w-6 h-6 animate-spin text-cyan-500" />
                <span>Connecting live screen stream...</span>
              </div>
            )}

            {/* Active Window Overlay Tag */}
            <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] text-cyan-300 border border-cyan-500/30 truncate max-w-[80%]">
              🖥️ {activeWindow}
            </div>
          </div>

          {/* Action Step Bar & Task Feed */}
          <div className="bg-slate-950/70 rounded-lg p-2 border border-slate-800 flex flex-col gap-1 text-xs">
            <div className="flex items-center justify-between text-slate-400 text-[11px]">
              <span className="flex items-center gap-1 font-medium text-cyan-400">
                <Play className="w-3 h-3 text-emerald-400" />
                {activeToolName ? `Executing: ${activeToolName}` : 'Idle - Monitoring Screen'}
              </span>
              <span className="text-[10px] text-slate-500">{autoShow ? 'Auto-Watch: ON' : 'Auto-Watch: OFF'}</span>
            </div>

            {/* Recent Task Steps */}
            {taskHistory.length > 0 && (
              <div className="flex flex-col gap-1 mt-1 max-h-16 overflow-y-auto pr-1">
                {taskHistory.map((t) => (
                  <div key={t.id} className="flex items-center justify-between text-[11px] text-slate-300 bg-slate-900/60 px-2 py-0.5 rounded">
                    <span className="truncate font-mono text-cyan-200">{t.name}</span>
                    <div className="flex items-center gap-1 text-[10px] text-slate-400">
                      <span>{t.time}</span>
                      {t.status === 'running' ? (
                        <Activity className="w-3 h-3 animate-spin text-emerald-400" />
                      ) : (
                        <CheckCircle className="w-3 h-3 text-emerald-400" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
