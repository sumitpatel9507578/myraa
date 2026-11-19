import React, { useState } from 'react';
import {
  Crown,
  Grid3X3,
  CircleDot,
  Brain,
  Hash,
  Type,
  Gamepad2,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
} from 'lucide-react';
import { ChessGame, ChessLiveCommentaryEvent } from './games/ChessGame.tsx';
import { TicTacToeGame } from './games/TicTacToeGame.tsx';
import { ConnectFourGame } from './games/ConnectFourGame.tsx';
import { MemoryMatchGame } from './games/MemoryMatchGame.tsx';
import { Game2048 } from './games/Game2048.tsx';
import { WordGuessGame } from './games/WordGuessGame.tsx';
import { SnakeGame } from './games/SnakeGame.tsx';
import { gameAudio } from '../utils/gameAudio.ts';

export type ArcadeGameId =
  | 'lobby'
  | 'chess'
  | 'connect4'
  | 'tictactoe'
  | 'memory'
  | '2048'
  | 'wordguess'
  | 'snake';

export interface ExternalChessMoveRequest {
  id: string;
  mode: 'stage' | 'execute' | 'cancel';
  move: string;
}

interface GamesWorkspaceProps {
  companionName: string;
  activeGame: ArcadeGameId;
  onSelectGame: (game: ArcadeGameId) => void;
  pendingChessMove?: ExternalChessMoveRequest | null;
  onChessMoveResult?: (
    id: string,
    ok: boolean,
    message: string,
    meta?: { san?: string; spokenDescription?: string }
  ) => void;
  onConfirmStagedVoiceMove?: () => void;
  onCancelStagedVoiceMove?: () => void;
  onChessLiveCommentary?: (event: ChessLiveCommentaryEvent) => void;
  isMicActive?: boolean;
  onToggleMic?: () => void;
  companionState?: string;
  liveCaption?: string;
}

const PRIMARY_GAME_TABS: Array<{
  id: Exclude<ArcadeGameId, 'lobby' | 'snake'>;
  title: string;
  icon: (active: boolean) => React.ReactNode;
}> = [
  {
    id: 'chess',
    title: 'Chess',
    icon: (active) => (
      <Crown className={`w-3.5 h-3.5 ${active ? 'text-white fill-white/30' : 'text-slate-300'}`} />
    ),
  },
  {
    id: 'connect4',
    title: 'Connect Four',
    icon: (active) => (
      <CircleDot className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-rose-400'}`} />
    ),
  },
  {
    id: 'tictactoe',
    title: 'Tic-Tac-Toe',
    icon: (active) => (
      <Grid3X3 className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-cyan-400'}`} />
    ),
  },
  {
    id: 'memory',
    title: 'Memory Match',
    icon: (active) => (
      <Brain className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-teal-300'}`} />
    ),
  },
  {
    id: '2048',
    title: '2048 Fusion',
    icon: (active) => (
      <Hash className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-amber-400'}`} />
    ),
  },
  {
    id: 'wordguess',
    title: 'Word Guess',
    icon: (active) => (
      <Type className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-sky-400'}`} />
    ),
  },
];

export const GamesWorkspace: React.FC<GamesWorkspaceProps> = ({
  companionName,
  activeGame,
  onSelectGame,
  pendingChessMove,
  onChessMoveResult,
  onConfirmStagedVoiceMove,
  onCancelStagedVoiceMove,
  onChessLiveCommentary,
  isMicActive = false,
  onToggleMic,
  companionState,
  liveCaption,
}) => {
  const [soundMuted, setSoundMuted] = useState(() => gameAudio.isMuted());

  const resolvedGame: Exclude<ArcadeGameId, 'lobby'> =
    activeGame === 'lobby' ? 'chess' : activeGame;

  const toggleSound = () => {
    const next = !soundMuted;
    setSoundMuted(next);
    gameAudio.setMuted(next);
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 gap-2.5">
      {/* Top Centered Game Pill Selector Row (matching target UI) */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex-1 flex items-center justify-start lg:justify-center overflow-x-auto scrollbar-none py-0.5">
          <div className="flex items-center gap-1.5 min-w-max">
            {PRIMARY_GAME_TABS.map((tab) => {
              const isActive = resolvedGame === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectGame(tab.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                    isActive
                      ? 'bg-gradient-to-r from-[#1d4ed8]/85 via-[#0284c7]/75 to-[#06b6d4]/55 border-cyan-300/80 text-white shadow-[0_0_22px_rgba(34,211,238,0.42)]'
                      : 'bg-[#0b1230]/85 hover:bg-[#131d47] border-indigo-400/25 text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.icon(isActive)}
                  <span>{tab.title}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => onSelectGame('snake')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                resolvedGame === 'snake'
                  ? 'bg-gradient-to-r from-[#1d4ed8]/85 via-[#0284c7]/75 to-[#06b6d4]/55 border-cyan-300/80 text-white shadow-[0_0_22px_rgba(34,211,238,0.42)]'
                  : 'bg-[#0b1230]/85 hover:bg-[#131d47] border-indigo-400/25 text-slate-400 hover:text-white'
              }`}
              title="Neon Snake"
            >
              <Gamepad2 className={`w-3.5 h-3.5 ${resolvedGame === 'snake' ? 'text-white' : 'text-emerald-400'}`} />
              <span>Snake</span>
            </button>
          </div>
        </div>

        {/* Compact Audio / Voice Controls on far right */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleMic && (
            <button
              type="button"
              onClick={onToggleMic}
              className={`px-2.5 py-1.5 rounded-full border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                isMicActive
                  ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                  : 'bg-[#0b1230]/85 hover:bg-[#131d47] border-indigo-400/25 text-slate-300'
              }`}
              title={isMicActive ? 'Mute voice move commands' : 'Enable voice move commands'}
            >
              {isMicActive ? (
                <Mic className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <MicOff className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span className="hidden xl:inline">{isMicActive ? 'Mic On' : 'Mic'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleSound}
            className="p-1.5 rounded-full bg-[#0b1230]/85 hover:bg-[#131d47] border border-indigo-400/25 text-slate-300 hover:text-white cursor-pointer transition-colors"
            title={soundMuted ? 'Unmute game SFX' : 'Mute game SFX'}
            aria-label={soundMuted ? 'Unmute game SFX' : 'Mute game SFX'}
          >
            {soundMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
            )}
          </button>
        </div>
      </div>

      {/* Main Game Stage (Fixed vertical offset -> zero board jump when Myraa speaks) */}
      <div className="flex-1 min-h-0 flex flex-col justify-start">
        {resolvedGame === 'chess' ? (
          <ChessGame
            companionName={companionName}
            externalMoveRequest={pendingChessMove}
            onExternalMoveResult={onChessMoveResult}
            onConfirmStagedVoiceMove={onConfirmStagedVoiceMove}
            onCancelStagedVoiceMove={onCancelStagedVoiceMove}
            onLiveCommentary={onChessLiveCommentary}
            isMicActive={isMicActive}
            onToggleMic={onToggleMic}
          />
        ) : (
          <div className="rounded-[24px] bg-[#090e26]/88 border border-indigo-400/30 p-4 sm:p-6 shadow-[0_14px_40px_rgba(2,6,23,0.75)] max-w-4xl w-full mx-auto">
            {resolvedGame === 'connect4' ? (
              <ConnectFourGame companionName={companionName} />
            ) : resolvedGame === 'tictactoe' ? (
              <TicTacToeGame companionName={companionName} />
            ) : resolvedGame === 'memory' ? (
              <MemoryMatchGame />
            ) : resolvedGame === '2048' ? (
              <Game2048 />
            ) : resolvedGame === 'wordguess' ? (
              <WordGuessGame companionName={companionName} />
            ) : (
              <SnakeGame />
            )}
          </div>
        )}
      </div>

      {/* Non-intrusive Fixed-Height Live Voice Caption Footer (below board so board never shifts) */}
      <div className="h-6 flex items-center justify-center shrink-0">
        {(isMicActive || (companionState === 'speaking' && liveCaption)) && (
          <div className="px-3.5 py-0.5 rounded-full bg-[#0b1230]/90 border border-cyan-400/35 text-[11px] text-cyan-200 flex items-center gap-2 max-w-full truncate">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                companionState === 'speaking' ? 'bg-cyan-400' : 'bg-emerald-400'
              }`}
            />
            <span className="truncate">
              {liveCaption
                ? `${companionName}: "${liveCaption}"`
                : `Listening... say e.g. "Myraa, move your knight to f3"`}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
