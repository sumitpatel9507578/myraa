import React from 'react';
import { Mic, Laptop, ShieldCheck, AlertTriangle, Play, Sparkles } from 'lucide-react';

interface HandsFreeIndicatorProps {
  isHandsFree: boolean;
  onToggleHandsFree: () => void;
  isAgentConnected: boolean;
  onOpenAgentModal: () => void;
  activeAction?: {
    tool: string;
    label: string;
    active: boolean;
  };
  pendingConfirmation?: {
    actionId: string;
    prompt: string;
    tool: string;
  } | null;
}

export const HandsFreeIndicator: React.FC<HandsFreeIndicatorProps> = ({
  isHandsFree,
  onToggleHandsFree,
  isAgentConnected,
  onOpenAgentModal,
  activeAction,
  pendingConfirmation,
}) => {
  return (
    <div className="flex flex-col items-center gap-2 z-20">
      {/* Top Status Capsule */}
      <div className="flex items-center gap-2 p-1 pl-3 pr-2 rounded-full bg-slate-900/90 border border-slate-800 backdrop-blur-xl shadow-lg">
        {/* Hands-Free State Badge */}
        <button
          onClick={onToggleHandsFree}
          className={`flex items-center gap-2 text-[11px] font-semibold tracking-wide transition-all cursor-pointer ${
            isHandsFree ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
          }`}
          title="Toggle Hands-Free Continuous Voice Mode"
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isHandsFree ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'
            }`}
          />
          <span>{isHandsFree ? 'HANDS-FREE ACTIVE' : 'PUSH TO TALK'}</span>
        </button>

        <span className="w-px h-3.5 bg-slate-800" />

        {/* Local Windows Agent Status */}
        <button
          onClick={onOpenAgentModal}
          className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium transition-all cursor-pointer border ${
            isAgentConnected
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
              : 'bg-amber-500/10 text-amber-300 border-amber-500/30 hover:bg-amber-500/20 animate-pulse'
          }`}
          title="Windows Local Companion Agent Status"
        >
          <Laptop className="w-3 h-3" />
          <span>{isAgentConnected ? 'PC Agent Connected' : 'Start PC Agent'}</span>
        </button>
      </div>

      {/* Tool Execution Toast */}
      {activeAction?.active && activeAction.label && (
        <div className="px-4 py-1.5 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-200 text-xs font-medium backdrop-blur-md shadow-md animate-in fade-in slide-in-from-top-1 flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400 animate-spin" />
          <span>{activeAction.label}</span>
        </div>
      )}

      {/* Pending Voice Confirmation Notice */}
      {pendingConfirmation && (
        <div className="px-4 py-2 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-medium backdrop-blur-md shadow-xl animate-in zoom-in-95 flex items-center gap-2.5 max-w-md text-center">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 animate-bounce" />
          <div>
            <p className="font-semibold text-amber-100">Voice Confirmation Requested</p>
            <p className="text-[11px] text-amber-300/90 mt-0.5">{pendingConfirmation.prompt}</p>
            <p className="text-[10px] text-slate-400 mt-1 italic">Say "Yes" to confirm or "No" to cancel</p>
          </div>
        </div>
      )}
    </div>
  );
};
