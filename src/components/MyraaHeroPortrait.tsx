import React, { useState } from 'react';
import { CompanionState } from '../types.ts';
import { Mic, MicOff, Volume2 } from 'lucide-react';

interface MyraaHeroPortraitProps {
  name: string;
  state: CompanionState;
  inputLevel: number;
  outputLevel: number;
  isMicActive: boolean;
  onClick: () => void;
}

export const MyraaHeroPortrait: React.FC<MyraaHeroPortraitProps> = ({
  name,
  state,
  inputLevel,
  outputLevel,
  isMicActive,
  onClick,
}) => {
  const [imgError, setImgError] = useState(false);

  const isSpeaking = state === 'speaking';
  const isListening = state === 'listening' || isMicActive;
  const isThinking = state === 'thinking' || state === 'proactive';
  const activeEnergy = isSpeaking ? outputLevel : isListening ? inputLevel : 0;

  const haloScale = 1 + Math.min(0.08, activeEnergy * 0.14);

  return (
    <button
      type="button"
      onClick={onClick}
      className="relative group flex items-center justify-center focus:outline-none cursor-pointer select-none shrink-0"
      aria-label={isMicActive ? `Mute microphone (${name})` : `Tap to speak with ${name}`}
    >
      {/* Ambient Radial Aura Backdrop */}
      <div
        className="absolute -inset-6 rounded-full pointer-events-none transition-all duration-300 blur-3xl"
        style={{
          background: isSpeaking
            ? 'radial-gradient(circle, rgba(34,211,238,0.42) 0%, rgba(168,85,247,0.22) 55%, transparent 80%)'
            : isListening
            ? 'radial-gradient(circle, rgba(16,185,129,0.34) 0%, rgba(56,189,248,0.20) 55%, transparent 80%)'
            : 'radial-gradient(circle, rgba(56,189,248,0.28) 0%, rgba(79,70,229,0.16) 55%, transparent 80%)',
          transform: `scale(${haloScale})`,
        }}
      />

      {/* Outer Holographic Rotating Ring */}
      <div
        className={`absolute w-[250px] h-[250px] sm:w-[285px] sm:h-[285px] xl:w-[315px] xl:h-[315px] rounded-full border transition-all duration-300 pointer-events-none ${
          isSpeaking
            ? 'border-cyan-300/60 shadow-[0_0_55px_rgba(34,211,238,0.42)]'
            : isListening
            ? 'border-emerald-400/50 shadow-[0_0_45px_rgba(16,185,129,0.3)]'
            : 'border-cyan-400/35 shadow-[0_0_40px_rgba(56,189,248,0.24)]'
        }`}
        style={{ transform: `scale(${haloScale})` }}
      >
        <div
          className="absolute inset-2 rounded-full border border-dashed border-sky-400/35 animate-ring-slow"
        />
        <div className="absolute -inset-2 rounded-full border border-indigo-400/15" />
      </div>

      {/* Portrait Cropped & Feathered Container */}
      <div
        className="relative w-[270px] h-[290px] sm:w-[305px] sm:h-[328px] xl:w-[335px] xl:h-[360px] overflow-hidden pointer-events-none"
        style={{
          WebkitMaskImage:
            'radial-gradient(ellipse 73% 77% at 50% 48%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.72) 74%, rgba(0,0,0,0) 97%)',
          maskImage:
            'radial-gradient(ellipse 73% 77% at 50% 48%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.72) 74%, rgba(0,0,0,0) 97%)',
        }}
      >
        {!imgError ? (
          <img
            src="/assets/aistudio/Myraa_AI_Companion_Dashboard_3c22ecd6.png"
            alt={`${name} AI Companion`}
            onError={() => setImgError(true)}
            draggable={false}
            className="absolute max-w-none select-none transition-transform duration-500 group-hover:scale-[1.02]"
            style={{
              width: '345%',
              height: 'auto',
              left: '-40.5%',
              top: '-15%',
            }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <div className="w-40 h-40 rounded-full bg-gradient-to-br from-cyan-400 via-blue-600 to-purple-600 flex items-center justify-center text-5xl font-bold text-white shadow-[0_0_50px_rgba(34,211,238,0.5)]">
              {name[0]}
            </div>
          </div>
        )}
      </div>

      {/* Subtle Bottom-Center Live Voice Status Tag on Hover or Active */}
      <div
        className={`absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full border text-[11px] font-medium backdrop-blur-md flex items-center gap-1.5 transition-all duration-200 whitespace-nowrap ${
          isSpeaking
            ? 'bg-cyan-950/85 border-cyan-400/50 text-cyan-200 opacity-100'
            : isMicActive
            ? 'bg-emerald-950/85 border-emerald-400/50 text-emerald-200 opacity-100'
            : isThinking
            ? 'bg-indigo-950/85 border-indigo-400/50 text-indigo-200 opacity-100'
            : 'bg-slate-950/80 border-slate-700/70 text-slate-300 opacity-0 group-hover:opacity-100'
        }`}
      >
        {isSpeaking ? (
          <>
            <Volume2 className="w-3 h-3 text-cyan-400 animate-pulse" />
            <span>Speaking...</span>
          </>
        ) : isMicActive ? (
          <>
            <Mic className="w-3 h-3 text-emerald-400 animate-pulse" />
            <span>Listening • Tap to mute</span>
          </>
        ) : isThinking ? (
          <>
            <span className="w-2 h-2 rounded-full bg-indigo-400 animate-ping" />
            <span>Thinking...</span>
          </>
        ) : (
          <>
            <MicOff className="w-3 h-3 text-cyan-400" />
            <span>Tap to speak</span>
          </>
        )}
      </div>
    </button>
  );
};
