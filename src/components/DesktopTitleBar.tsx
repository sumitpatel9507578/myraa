import React, { useState, useEffect } from 'react';
import { Minus, Square, X, Sparkles, Shield, Cpu, Mic } from 'lucide-react';

interface DesktopTitleBarProps {
  isGeminiConnected: boolean;
  isAgentConnected: boolean;
  isMicActive: boolean;
  onOpenAgentModal: () => void;
}

export const DesktopTitleBar: React.FC<DesktopTitleBarProps> = ({
  isGeminiConnected,
  isAgentConnected,
  isMicActive,
  onOpenAgentModal,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [isElectron, setIsElectron] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.isElectron) {
      setIsElectron(true);
      window.electronAPI.isMaximized().then(setIsMaximized);
    }
  }, []);

  if (!isElectron) {
    return null;
  }

  const handleMinimize = () => {
    window.electronAPI?.minimizeWindow();
  };

  const handleMaximize = async () => {
    await window.electronAPI?.maximizeWindow();
    const max = await window.electronAPI?.isMaximized();
    setIsMaximized(Boolean(max));
  };

  const handleClose = () => {
    window.electronAPI?.closeWindow();
  };

  return (
    <div
      className="w-full h-9 bg-slate-950 border-b border-slate-800/80 flex items-center justify-between px-3 select-none z-50 text-xs font-sans text-slate-300"
      style={{ WebkitAppRegion: 'drag' } as any}
    >
      {/* Brand & Indicators */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 font-bold tracking-wider text-[11px] text-cyan-400">
          <Sparkles className="w-3.5 h-3.5" />
          <span>MYRAA DESKTOP</span>
        </div>

        {/* Live Indicators */}
        <div className="flex items-center gap-2 text-[10px]" style={{ WebkitAppRegion: 'no-drag' } as any}>
          <span
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full font-mono border ${
              isGeminiConnected
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isGeminiConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            Gemini Live
          </span>

          <button
            onClick={onOpenAgentModal}
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full font-mono border cursor-pointer hover:brightness-125 transition-all ${
              isAgentConnected
                ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
            }`}
          >
            <Shield className="w-2.5 h-2.5" />
            <span>Agent: IPC Direct</span>
          </button>

          <span
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full font-mono border ${
              isMicActive
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
          >
            <Mic className="w-2.5 h-2.5" />
            <span>{isMicActive ? 'Mic: Listening' : 'Mic: Ready'}</span>
          </span>
        </div>
      </div>

      {/* Window Controls */}
      <div className="flex items-center" style={{ WebkitAppRegion: 'no-drag' } as any}>
        <button
          onClick={handleMinimize}
          className="h-9 w-10 flex items-center justify-center hover:bg-slate-800 text-slate-400 hover:text-slate-100 transition-colors"
          title="Minimize"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleMaximize}
          className="h-9 w-10 flex items-center justify-center hover:bg-slate-800 text-slate-400 hover:text-slate-100 transition-colors"
          title={isMaximized ? 'Restore' : 'Maximize'}
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          onClick={handleClose}
          className="h-9 w-10 flex items-center justify-center hover:bg-rose-600 text-slate-400 hover:text-white transition-colors"
          title="Close (Minimize to Tray)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
