import React, { useState } from 'react';
import { Volume2, Check, Sparkles, X, Sliders, Shield, Zap } from 'lucide-react';
import { CompanionProfile, VoiceName } from '../types.ts';
import { COMPANION_PROFILES } from '../data/companions.ts';

interface CompanionSelectorModalProps {
  currentCompanion: CompanionProfile;
  onSelectCompanion: (companion: CompanionProfile) => void;
  isOpen: boolean;
  onClose: () => void;
  onAuditionVoice: (voice: VoiceName, sampleText: string) => Promise<void>;
  isAuditioning: boolean;
}

export const CompanionSelectorModal: React.FC<CompanionSelectorModalProps> = ({
  currentCompanion,
  onSelectCompanion,
  isOpen,
  onClose,
  onAuditionVoice,
  isAuditioning,
}) => {
  const [auditioningVoice, setAuditioningVoice] = useState<VoiceName | null>(null);

  if (!isOpen) return null;

  const handleAudition = async (e: React.MouseEvent, profile: CompanionProfile) => {
    e.stopPropagation();
    setAuditioningVoice(profile.voice);
    try {
      await onAuditionVoice(profile.voice, profile.sampleGreeting);
    } finally {
      setAuditioningVoice(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">Choose Your Companion</h2>
              <p className="text-xs text-slate-400">Select emotional resonance, tone, and voice personality</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Profiles Grid */}
        <div className="flex-1 overflow-y-auto py-4 space-y-3 pr-1">
          {COMPANION_PROFILES.map((profile) => {
            const isSelected = profile.id === currentCompanion.id;
            const isPlayingThis = auditioningVoice === profile.voice;

            return (
              <div
                key={profile.id}
                onClick={() => onSelectCompanion(profile)}
                className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-4 group ${
                  isSelected
                    ? 'bg-slate-800/90 border-cyan-500/50 shadow-lg shadow-cyan-950/20 ring-1 ring-cyan-500/30'
                    : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700/80 hover:bg-slate-800/40'
                }`}
              >
                {/* Left: Avatar & Info */}
                <div className="flex items-center gap-3.5">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-inner relative overflow-hidden shrink-0"
                    style={{
                      background: `radial-gradient(circle at 30% 30%, #ffffff 0%, ${profile.colorScheme.primary} 70%, #0f172a 100%)`,
                    }}
                  >
                    <span className="text-sm font-bold text-white drop-shadow-md">
                      {profile.name[0]}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-semibold text-slate-100">{profile.name}</h4>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-mono">
                        Voice: {profile.voice}
                      </span>
                      {isSelected && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center gap-1">
                          <Check className="w-2.5 h-2.5" />
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{profile.tagline}</p>
                    <p className="text-[11px] text-slate-500 italic mt-0.5">"{profile.sampleGreeting}"</p>
                  </div>
                </div>

                {/* Right: Audition button & Select indicator */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => handleAudition(e, profile)}
                    disabled={isAuditioning}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-all ${
                      isPlayingThis
                        ? 'bg-cyan-500 text-slate-950 border-cyan-400 animate-pulse'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white hover:border-slate-600 hover:bg-slate-800'
                    }`}
                    title="Audition voice sample"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{isPlayingThis ? 'Speaking...' : 'Audition'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer info */}
        <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-cyan-400" />
            <span>Low-latency real-time voice streaming with barge-in support</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-medium text-xs transition-colors"
          >
            Apply Companion
          </button>
        </div>
      </div>
    </div>
  );
};
