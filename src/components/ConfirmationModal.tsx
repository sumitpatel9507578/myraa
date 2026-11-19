import React from 'react';
import { AlertTriangle, Check, X, ShieldAlert } from 'lucide-react';

interface ConfirmationModalProps {
  isOpen: boolean;
  actionId: string;
  prompt: string;
  tool: string;
  onConfirm: (actionId: string) => void;
  onCancel: (actionId: string) => void;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  actionId,
  prompt,
  tool,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in">
      <div className="bg-slate-900 border border-amber-500/40 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl p-6 text-center animate-in zoom-in-95 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400">
          <AlertTriangle className="w-6 h-6 animate-pulse" />
        </div>

        <div>
          <h3 className="font-semibold text-base text-slate-100 flex items-center justify-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            Confirmation Required
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Operation: <span className="font-mono text-amber-300">{tool}</span>
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-amber-500/20 text-xs text-amber-200 leading-relaxed font-medium">
          {prompt}
        </div>

        <p className="text-[11px] text-slate-400 italic">
          You can simply say <span className="text-emerald-400 font-semibold">"Yes"</span> or <span className="text-rose-400 font-semibold">"No"</span> into your microphone, or click below.
        </p>

        <div className="flex items-center gap-3 pt-2">
          <button
            onClick={() => onCancel(actionId)}
            className="flex-1 py-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-750 text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <X className="w-4 h-4 text-rose-400" />
            <span>Cancel (No)</span>
          </button>
          <button
            onClick={() => onConfirm(actionId)}
            className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-md shadow-amber-950/30 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Proceed (Yes)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
