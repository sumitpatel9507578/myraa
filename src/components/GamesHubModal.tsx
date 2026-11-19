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
  X,
  LayoutGrid,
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

interface GamesHubModalProps {
  isOpen: boolean;
  onClose: () => void;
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

const GAME_CATALOG: Array<{
  id: Exclude<ArcadeGameId, 'lobby'>;
  title: string;
  subtitle: string;
  modeLabel: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'chess',
    title: 'Grandmaster Chess',
    subtitle: 'Full rules, Alpha-Beta AI, voice moves & hints',
    modeLabel: 'vs AI / Voice',
    icon: <Crown className="w-5 h-5 text-amber-400" />,
  },
  {
    id: 'connect4',
    title: 'Connect Four',
    subtitle: 'Drop gold & rose discs in 7x6 tactical strategy',
    modeLabel: 'vs AI',
    icon: <CircleDot className="w-5 h-5 text-rose-400" />,
  },
  {
    id: 'tictactoe',
    title: 'Tic-Tac-Toe',
    subtitle: 'Quick 3x3 rounds against unbeatable Minimax AI',
    modeLabel: 'vs AI',
    icon: <Grid3X3 className="w-5 h-5 text-cyan-400" />,
  },
  {
    id: 'memory',
    title: 'Memory Match',
    subtitle: 'Flip & pair all 8 icon sets in minimum moves',
    modeLabel: 'Solo Focus',
    icon: <Brain className="w-5 h-5 text-emerald-400" />,
  },
  {
    id: '2048',
    title: '2048 Fusion',
    subtitle: 'Slide & merge numbered tiles to reach 2048',
    modeLabel: 'Puzzle',
    icon: <Hash className="w-5 h-5 text-orange-400" />,
  },
  {
    id: 'wordguess',
    title: 'Word Guess',
    subtitle: 'Crack the 5-letter word with optional Myraa clues',
    modeLabel: 'Word Puzzle',
    icon: <Type className="w-5 h-5 text-violet-400" />,
  },
  {
    id: 'snake',
    title: 'Neon Snake',
    subtitle: 'Classic high-speed arcade survival on tactical grid',
    modeLabel: 'Arcade',
    icon: <Gamepad2 className="w-5 h-5 text-teal-400" />,
  },
];

export const GamesHubModal: React.FC<GamesHubModalProps> = ({
  isOpen,
  onClose,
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

  if (!isOpen) return null;

  const toggleSound = () => {
    const next = !soundMuted;
    setSoundMuted(next);
    gameAudio.setMuted(next);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-3 bg-slate-950/85 backdrop-blur-md animate-in fade-in">
      <div
        className={`bg-slate-900/95 border border-slate-700/80 rounded-2xl sm:rounded-3xl w-full ${
          activeGame === 'chess' ? 'max-w-[1040px]' : 'max-w-4xl'
        } max-h-[97dvh] overflow-hidden shadow-2xl flex flex-col`}
      >
        {/* Arcade Header Bar */}
        <div className="px-4 py-2 sm:py-2.5 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-950/70 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400 shrink-0" />
            <div className="truncate">
              <h3 className="text-sm font-semibold text-slate-100 truncate leading-tight">
                {companionName} Game Arcade
              </h3>
              <p className="text-[10px] text-slate-400 truncate hidden sm:block">
                Say e.g. &quot;Myraa, move your knight to f3&quot; — confirms aloud before moving
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleMic && (
              <button
                type="button"
                onClick={onToggleMic}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-all ${
                  isMicActive
                    ? 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/50 text-rose-200 animate-pulse'
                    : 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200'
                }`}
                title={isMicActive ? 'Mute voice commands' : 'Enable voice move commands'}
              >
                {isMicActive ? (
                  <>
                    <MicOff className="w-3.5 h-3.5 text-rose-400" />
                    <span>Listening</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Voice Move</span>
                  </>
                )}
              </button>
            )}
            {activeGame !== 'lobby' && (
              <button
                type="button"
                onClick={() => onSelectGame('lobby')}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>All Games</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleSound}
              className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title={soundMuted ? 'Unmute game sounds' : 'Mute game sounds'}
            >
              {soundMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Close games arcade"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Voice Caption Bar (when mic active or companion speaking) */}
        {(isMicActive || (companionState === 'speaking' && liveCaption)) && (
          <div className="px-4 py-1 border-b border-slate-800/70 bg-slate-900/80 flex items-center justify-between gap-3 text-[11px] shrink-0">
            <span className="flex items-center gap-2 text-cyan-300 font-medium truncate">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  companionState === 'speaking'
                    ? 'bg-cyan-400 animate-ping'
                    : 'bg-emerald-400 animate-pulse'
                }`}
              />
              <span className="truncate">
                {liveCaption
                  ? `${companionName}: "${liveCaption}"`
                  : `Listening... say a move like "Myraa, move your knight to f3"`}
              </span>
            </span>
          </div>
        )}

        {/* Quick Game Switcher Tabs */}
        <div className="px-3 py-1.5 border-b border-slate-800/80 bg-slate-950/40 overflow-x-auto scrollbar-none shrink-0">
          <div className="flex items-center gap-1 min-w-max">
            {GAME_CATALOG.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onSelectGame(g.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeGame === g.id
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 border border-transparent'
                }`}
              >
                <span className="scale-75">{g.icon}</span>
                <span>{g.title}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Main Game Stage */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto ${
            activeGame === 'chess' ? 'p-2.5 sm:p-3.5' : 'p-5'
          }`}
        >
          {activeGame === 'lobby' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {GAME_CATALOG.map((game) => (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => onSelectGame(game.id)}
                  className="text-left p-4 rounded-2xl bg-slate-950/80 hover:bg-slate-800/80 border border-slate-800 hover:border-cyan-500/40 transition-all flex flex-col justify-between gap-4 cursor-pointer group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 group-hover:border-cyan-500/30 transition-colors">
                      {game.icon}
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">{game.modeLabel}</span>
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-slate-100 group-hover:text-cyan-300 transition-colors">
                      {game.title}
                    </h4>
                    <p className="text-xs text-slate-400 leading-relaxed">{game.subtitle}</p>
                  </div>
                  <span className="text-xs font-medium text-cyan-400 group-hover:translate-x-0.5 transition-transform">
                    Play Now →
                  </span>
                </button>
              ))}
            </div>
          ) : activeGame === 'chess' ? (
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
          ) : activeGame === 'connect4' ? (
            <ConnectFourGame companionName={companionName} />
          ) : activeGame === 'tictactoe' ? (
            <TicTacToeGame companionName={companionName} />
          ) : activeGame === 'memory' ? (
            <MemoryMatchGame />
          ) : activeGame === '2048' ? (
            <Game2048 />
          ) : activeGame === 'wordguess' ? (
            <WordGuessGame companionName={companionName} />
          ) : (
            <SnakeGame />
          )}
        </div>
      </div>
    </div>
  );
};

