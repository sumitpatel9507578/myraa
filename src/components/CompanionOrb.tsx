import React from 'react';
import { CompanionProfile, CompanionState } from '../types.ts';

interface CompanionOrbProps {
  companion: CompanionProfile;
  state: CompanionState;
  inputLevel: number;  // 0.0 to 1.0 (mic volume)
  outputLevel: number; // 0.0 to 1.0 (companion speech volume)
  onClick?: () => void;
  isMuted?: boolean;
}

export const CompanionOrb: React.FC<CompanionOrbProps> = ({
  companion,
  state,
  inputLevel,
  outputLevel,
  onClick,
  isMuted,
}) => {
  // Compute dynamic scale and glow based on audio amplitude
  const activeLevel = state === 'listening' ? inputLevel : state === 'speaking' ? outputLevel : 0;
  const dynamicScale = 1 + activeLevel * 0.35;
  const dynamicGlow = Math.min(60, 20 + activeLevel * 80);

  // Status text & colors
  const getStatusLabel = () => {
    if (isMuted) return 'Microphone Muted';
    switch (state) {
      case 'listening':
        return inputLevel > 0.03 ? 'Hearing your voice...' : 'Listening (speak anytime)...';
      case 'thinking':
        return 'Thinking...';
      case 'proactive':
        return `${companion.name} is checking in...`;
      case 'speaking':
        return `${companion.name} is speaking...`;
      case 'interrupted':
        return 'Paused for you';
      case 'idle':
      default:
        return 'Ready to talk';
    }
  };

  const getStatusBadgeColor = () => {
    switch (state) {
      case 'listening':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
      case 'thinking':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse';
      case 'proactive':
        return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40 animate-pulse';
      case 'speaking':
        return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40';
      case 'interrupted':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
      default:
        return 'bg-slate-800/80 text-slate-300 border-slate-700/60';
    }
  };

  return (
    <div className="relative flex flex-col items-center justify-center select-none py-6">
      {/* Outer ambient glow rings */}
      <div
        className="absolute w-72 h-72 rounded-full transition-all duration-300 pointer-events-none blur-3xl opacity-40"
        style={{
          background: `radial-gradient(circle, ${companion.colorScheme.primary} 0%, transparent 70%)`,
          transform: `scale(${1 + activeLevel * 0.5})`,
        }}
      />

      {/* Ripple rings when speaking or listening */}
      {(state === 'speaking' || state === 'listening') && (
        <>
          <div
            className="absolute w-64 h-64 rounded-full border border-cyan-400/20 pointer-events-none transition-transform duration-150 animate-ping opacity-30"
            style={{
              animationDuration: state === 'speaking' ? '2.5s' : '3s',
              borderColor: companion.colorScheme.primary,
            }}
          />
          <div
            className="absolute w-80 h-80 rounded-full border border-teal-300/10 pointer-events-none transition-transform duration-300 animate-pulse opacity-20"
            style={{ borderColor: companion.colorScheme.accent }}
          />
        </>
      )}

      {/* Main Interactive Orb */}
      <button
        onClick={onClick}
        className="relative group w-48 h-48 sm:w-56 sm:h-56 rounded-full cursor-pointer focus:outline-none focus:ring-4 focus:ring-cyan-500/30 transition-transform duration-200 active:scale-95"
        style={{
          transform: `scale(${dynamicScale})`,
        }}
        aria-label={`Companion ${companion.name}, currently ${state}`}
      >
        {/* Core dynamic sphere */}
        <div
          className={`w-full h-full rounded-full transition-all duration-300 relative overflow-hidden shadow-2xl flex items-center justify-center ${
            state === 'idle' ? 'animate-breathe' : ''
          }`}
          style={{
            background: `radial-gradient(circle at 35% 30%, #ffffff 0%, ${companion.colorScheme.primary} 45%, #0f172a 90%)`,
            boxShadow: `0 0 ${dynamicGlow}px ${companion.colorScheme.glow}, inset 0 0 25px rgba(255,255,255,0.4)`,
          }}
        >
          {/* Internal fluid light swirls */}
          <div
            className="absolute inset-0 opacity-60 mix-blend-screen pointer-events-none"
            style={{
              background: `conic-gradient(from 180deg at 50% 50%, ${companion.colorScheme.primary}, ${companion.colorScheme.accent}, #ffffff, ${companion.colorScheme.primary})`,
              filter: 'blur(16px)',
              animation: state === 'speaking' ? 'spin 4s linear infinite' : 'spin 14s linear infinite',
            }}
          />

          {/* Shimmer overlay */}
          <div className="absolute inset-2 rounded-full border border-white/30 opacity-70 pointer-events-none" />

          {/* Center core pulse */}
          <div
            className="relative z-10 w-20 h-20 rounded-full bg-white/20 backdrop-blur-sm border border-white/40 flex items-center justify-center transition-all duration-150"
            style={{
              transform: `scale(${1 + activeLevel * 0.4})`,
            }}
          >
            {state === 'thinking' ? (
              <div className="w-8 h-8 rounded-full border-2 border-white/60 border-t-transparent animate-spin" />
            ) : state === 'interrupted' ? (
              <span className="text-xs font-semibold text-rose-200 uppercase tracking-widest">Pivot</span>
            ) : (
              <div
                className="w-10 h-10 rounded-full bg-white/40 transition-transform duration-100"
                style={{
                  transform: `scale(${0.8 + activeLevel * 0.6})`,
                  filter: 'blur(2px)',
                }}
              />
            )}
          </div>
        </div>
      </button>

      {/* Floating Status & Emotion Pill */}
      <div className="mt-6 flex flex-col items-center gap-1.5 z-10">
        <div
          onClick={onClick}
          role="button"
          tabIndex={0}
          title="Click to talk or interrupt"
          className={`px-4 py-1.5 rounded-full text-xs font-medium tracking-wide border backdrop-blur-md transition-all duration-300 shadow-lg flex items-center gap-2 cursor-pointer hover:brightness-110 active:scale-95 ${getStatusBadgeColor()}`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              state === 'speaking'
                ? 'bg-cyan-400 animate-ping'
                : state === 'listening'
                ? 'bg-emerald-400 animate-pulse'
                : state === 'interrupted'
                ? 'bg-rose-400'
                : state === 'thinking'
                ? 'bg-amber-400 animate-pulse'
                : 'bg-slate-400'
            }`}
          />
          <span>{getStatusLabel()}</span>
        </div>

        <p className="text-xs text-slate-400/80 font-normal">
          {state === 'speaking'
            ? 'Speak anytime to interrupt gracefully'
            : state === 'listening'
            ? 'Natural conversational flow active'
            : `Attuned with ${companion.name}`}
        </p>
      </div>
    </div>
  );
};
