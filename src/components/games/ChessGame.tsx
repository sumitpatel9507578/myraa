import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, useId } from 'react';
import {
  RotateCcw,
  Lightbulb,
  ArrowUpDown,
  Trophy,
  Crown,
  Cpu,
  RefreshCw,
  Copy,
  Check,
  BookOpen,
  Clock,
  ChevronFirst,
  ChevronLeft,
  ChevronRight,
  ChevronLast,
  BarChart3,
  Flag,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Play,
  Loader2,
  Mic,
  X,
  Volume2,
  VolumeX,
  Crosshair,
} from 'lucide-react';
import {
  CanonicalChessDifficulty,
  ChessMove,
  ChessState,
  GameMomentAnalysis,
  MoveEvaluation,
  MoveQuality,
  MyraaEloState,
  PieceColor,
  PieceType,
  SquareCoord,
  analyzeCompletedGame,
  applyChessMatchEloUpdate,
  chooseChessAiMove,
  chooseChessAiMoveWithBook,
  computeMatchReviewStats,
  computeMaterialAdvantage,
  createDefaultEloState,
  createInitialChessState,
  evaluatePlayerMove,
  evaluateWhiteAdvantageCp,
  findKing,
  getChessGameStatus,
  getLegalMoves,
  loadMyraaEloState,
  makeChessMove,
  normalizeDifficulty,
  parseVoiceOrTextMove,
  describeChessMoveForSpeech,
  saveMyraaEloState,
} from '../../utils/chessEngine.ts';
import { detectOpeningName, lookupOpeningBookMove } from '../../utils/chessOpeningBook.ts';
import { gameAudio } from '../../utils/gameAudio.ts';

interface AiCoachMoveNote {
  ply: number;
  san: string;
  whyItMatters: string;
  betterLineExplanation: string;
}

interface AiCoachReport {
  headline: string;
  overallCoachReview: string;
  openingFeedback: string;
  tacticalThemes: string[];
  moveNotes: AiCoachMoveNote[];
  nextGameTip: string;
}

interface LinePreviewState {
  ply: number;
  moves: ChessMove[];
  states: ChessState[];
  stepIdx: number;
  lineText: string;
}

export interface ChessLiveCommentaryEvent {
  priority: 'high' | 'normal';
  kind: 'player_move' | 'ai_move' | 'game_over' | 'difficulty_change';
  summaryForMyraa: string;
  spokenFallbackText?: string;
}

export interface ChessGameProps {
  companionName: string;
  externalMoveRequest?: {
    id: string;
    mode: 'stage' | 'execute' | 'cancel';
    move: string;
  } | null;
  onExternalMoveResult?: (
    id: string,
    ok: boolean,
    message: string,
    meta?: { san?: string; spokenDescription?: string }
  ) => void;
  onConfirmStagedVoiceMove?: () => void;
  onCancelStagedVoiceMove?: () => void;
  onLiveCommentary?: (event: ChessLiveCommentaryEvent) => void;
  isMicActive?: boolean;
  onToggleMic?: () => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

type TimeControlId = '3+2' | '5+0' | '10+0' | 'unlimited';

const TIME_CONTROLS: Record<
  TimeControlId,
  { label: string; initialMs: number; incrementMs: number }
> = {
  '3+2': { label: '3+2', initialMs: 3 * 60 * 1000, incrementMs: 2000 },
  '5+0': { label: '5+0', initialMs: 5 * 60 * 1000, incrementMs: 0 },
  '10+0': { label: '10+0', initialMs: 10 * 60 * 1000, incrementMs: 0 },
  unlimited: { label: 'Untimed', initialMs: 0, incrementMs: 0 },
};

function formatChessClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (clamped < 20000 && clamped > 0) {
    const tenths = Math.floor((clamped % 1000) / 100);
    return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const QUALITY_STYLES: Record<
  MoveQuality,
  {
    badgeBg: string;
    badgeText: string;
    pillClass: string;
    symbol: string;
    label: string;
  }
> = {
  brilliant: {
    badgeBg: 'bg-cyan-400 border-cyan-100 shadow-cyan-500/60',
    badgeText: 'text-slate-950',
    pillClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50',
    symbol: '!!',
    label: 'Brilliant',
  },
  great: {
    badgeBg: 'bg-sky-400 border-sky-100 shadow-sky-500/50',
    badgeText: 'text-slate-950',
    pillClass: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
    symbol: '!',
    label: 'Great',
  },
  best: {
    badgeBg: 'bg-emerald-400 border-emerald-100 shadow-emerald-500/50',
    badgeText: 'text-slate-950',
    pillClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
    symbol: '★',
    label: 'Best',
  },
  good: {
    badgeBg: 'bg-lime-400 border-lime-100 shadow-lime-500/40',
    badgeText: 'text-slate-950',
    pillClass: 'bg-lime-500/15 text-lime-200 border-lime-400/40',
    symbol: '✓',
    label: 'Good',
  },
  inaccuracy: {
    badgeBg: 'bg-amber-400 border-amber-100 shadow-amber-500/50',
    badgeText: 'text-slate-950',
    pillClass: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
    symbol: '?!',
    label: 'Inaccuracy',
  },
  mistake: {
    badgeBg: 'bg-orange-500 border-orange-200 shadow-orange-500/50',
    badgeText: 'text-white',
    pillClass: 'bg-orange-500/20 text-orange-200 border-orange-400/50',
    symbol: '?',
    label: 'Mistake',
  },
  miss: {
    badgeBg: 'bg-pink-500 border-pink-200 shadow-pink-500/50',
    badgeText: 'text-white',
    pillClass: 'bg-pink-500/20 text-pink-200 border-pink-400/50',
    symbol: '✕',
    label: 'Miss',
  },
  blunder: {
    badgeBg: 'bg-rose-600 border-rose-200 shadow-rose-600/60',
    badgeText: 'text-white',
    pillClass: 'bg-rose-500/25 text-rose-200 border-rose-400/60',
    symbol: '??',
    label: 'Blunder',
  },
};

const THINKING_PHRASES = [
  'Analyzing your move...',
  'Calculating tactics...',
  'Scanning counterplay...',
  'Checking candidate lines...',
];

/**
 * Jeweled Crystalline & Gold-Trimmed Vector Chess Pieces.
 * White: Ivory enamel, burnished gold filigree, sky-blue sapphire cores.
 * Black: Obsidian crystal, luminous violet/cobalt rim glow & amethyst orbs.
 */
const ChessPieceSvg: React.FC<{
  type: PieceType;
  color: PieceColor;
  className?: string;
}> = ({ type, color, className = 'w-[78%] h-[78%]' }) => {
  const uid = useId().replace(/:/g, '');
  const isW = color === 'w';
  const bodyGrad = `url(#${uid}-body)`;
  const accentGrad = `url(#${uid}-accent)`;
  const gemGrad = `url(#${uid}-gem)`;
  const rimColor = isW ? '#78350f' : '#c084fc';
  const innerLine = isW ? '#b45309' : '#60a5fa';

  return (
    <svg
      viewBox="0 0 48 48"
      className={`${className} select-none pointer-events-none shrink-0`}
      style={{
        filter: isW
          ? 'drop-shadow(0 2px 3px rgba(15,23,42,0.55)) drop-shadow(0 0 4px rgba(56,189,248,0.28))'
          : 'drop-shadow(0 2px 3px rgba(2,6,23,0.85)) drop-shadow(0 0 6px rgba(139,92,246,0.65))',
      }}
      aria-hidden="true"
    >
      <defs>
        {isW ? (
          <>
            <linearGradient id={`${uid}-body`} x1="15%" y1="5%" x2="85%" y2="95%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="55%" stopColor="#f1f5f9" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
            <linearGradient id={`${uid}-accent`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="48%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
            <radialGradient id={`${uid}-gem`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="45%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0369a1" />
            </radialGradient>
          </>
        ) : (
          <>
            <linearGradient id={`${uid}-body`} x1="15%" y1="5%" x2="85%" y2="95%">
              <stop offset="0%" stopColor="#312e81" />
              <stop offset="52%" stopColor="#131636" />
              <stop offset="100%" stopColor="#050614" />
            </linearGradient>
            <linearGradient id={`${uid}-accent`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e879f9" />
              <stop offset="50%" stopColor="#8b5cf6" />
              <stop offset="100%" stopColor="#3b82f6" />
            </linearGradient>
            <radialGradient id={`${uid}-gem`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#f5d0fe" />
              <stop offset="45%" stopColor="#a855f7" />
              <stop offset="100%" stopColor="#1d4ed8" />
            </radialGradient>
          </>
        )}
      </defs>

      {type === 'p' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M14 41h20l-2-4H16l-2 4z"
            fill={accentGrad}
            stroke={rimColor}
            strokeWidth="1.2"
          />
          <path
            d="M17.5 37c1.2-5 3.2-9 3.6-14h5.8c.4 5 2.4 9 3.6 14H17.5z"
            fill={bodyGrad}
            stroke={rimColor}
            strokeWidth="1.3"
          />
          <ellipse cx="24" cy="22.5" rx="6.2" ry="2" fill={accentGrad} stroke={rimColor} strokeWidth="1" />
          <circle cx="24" cy="14.5" r="6.2" fill={gemGrad} stroke={rimColor} strokeWidth="1.2" />
          <ellipse cx="22" cy="12.3" rx="2.1" ry="1.3" fill="#ffffff" opacity="0.65" />
        </g>
      )}

      {type === 'r' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M11 41h26v-3.5H11V41z"
            fill={accentGrad}
            stroke={rimColor}
            strokeWidth="1.2"
          />
          <path
            d="M14.5 37.5l1.5-4h16l1.5 4H14.5z"
            fill={accentGrad}
            stroke={rimColor}
            strokeWidth="1.1"
          />
          <path
            d="M16 33.5V18h16v15.5H16z"
            fill={bodyGrad}
            stroke={rimColor}
            strokeWidth="1.3"
          />
          <path
            d="M13 18l-1-2.5h24l-1 2.5H13zM12 15.5V9.5h4.5v2.4h4.5V9.5h6v2.4h4.5V9.5H36v6H12z"
            fill={accentGrad}
            stroke={rimColor}
            strokeWidth="1.2"
          />
          <rect x="21.5" y="21" width="5" height="9.5" rx="1.8" fill={gemGrad} stroke={innerLine} strokeWidth="0.9" />
          <rect x="22.7" y="22.2" width="1.5" height="4" rx="0.7" fill="#ffffff" opacity="0.6" />
        </g>
      )}

      {type === 'n' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M12 41h24l-2-4H14l-2 4z"
            fill={accentGrad}
            stroke={rimColor}
            strokeWidth="1.2"
          />
          <path
            d="M15.5 37c0-7.5 7.5-7 7.2-15.2 0 0-3.2 2.4-6.4 3.4-2.2.7-4.5-.2-4.8-2.3-.3-2 2.2-5 4.8-7.4l2.2-2.2-.5-4 3.6 2.5c1.6-2 3.2-2.4 3.8-.5 7.5 1.8 11.8 9.2 11.3 25.7H15.5z"
            fill={bodyGrad}
            stroke={rimColor}
            strokeWidth="1.35"
          />
          <path
            d="M28.5 14.5c4.2 3.2 6.2 9.5 6 19.5"
            fill="none"
            stroke={accentGrad}
            strokeWidth="2.2"
          />
          <circle cx="19.5" cy="17" r="1.4" fill={gemGrad} />
          <path d="M17.5 32.5h14.5" stroke={accentGrad} strokeWidth="1.8" />
        </g>
      )}

      {type === 'b' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M12.5 41h23l-2-3.8h-19l-2 3.8z"
            fill={accentGrad}
            stroke={rimColor}
            strokeWidth="1.2"
          />
          <path
            d="M16 37.2c-.8-3 1.2-5.4 2.4-6.7-3.4-2.8-3.8-9.8 5.6-17 9.4 7.2 9 14.2 5.6 17 1.2 1.3 3.2 3.7 2.4 6.7H16z"
            fill={bodyGrad}
            stroke={rimColor}
            strokeWidth="1.3"
          />
          <circle cx="24" cy="9.5" r="3" fill={accentGrad} stroke={rimColor} strokeWidth="1.1" />
          <path
            d="M24 18.5l4 5.5-4 5.5-4-5.5 4-5.5z"
            fill={gemGrad}
            stroke={innerLine}
            strokeWidth="1"
          />
          <path d="M18 32.5h12" stroke={accentGrad} strokeWidth="2" />
        </g>
      )}

      {type === 'q' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M11.5 41h25l-2-3.8h-21l-2 3.8z"
            fill={accentGrad}
            stroke={rimColor}
            strokeWidth="1.2"
          />
          <path
            d="M14.5 37.2c-1-3 .5-5.5 1.3-7.4L10.5 16l6.8 8.2L17 12l7 11.2L31 12l-.3 12.2 6.8-8.2-5.3 13.8c.8 1.9 2.3 4.4 1.3 7.4h-19z"
            fill={bodyGrad}
            stroke={rimColor}
            strokeWidth="1.3"
          />
          <path d="M16 32h16" stroke={accentGrad} strokeWidth="2.2" />
          <circle cx="10.2" cy="14.2" r="2.1" fill={gemGrad} stroke={rimColor} strokeWidth="0.9" />
          <circle cx="17" cy="10.5" r="2.2" fill={gemGrad} stroke={rimColor} strokeWidth="0.9" />
          <circle cx="24" cy="8.5" r="2.6" fill={gemGrad} stroke={rimColor} strokeWidth="1" />
          <circle cx="31" cy="10.5" r="2.2" fill={gemGrad} stroke={rimColor} strokeWidth="0.9" />
          <circle cx="37.8" cy="14.2" r="2.1" fill={gemGrad} stroke={rimColor} strokeWidth="0.9" />
          <path d="M24 23l3.2 4.2-3.2 3.8-3.2-3.8L24 23z" fill={gemGrad} stroke={innerLine} strokeWidth="0.9" />
        </g>
      )}

      {type === 'k' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 4.5v8M20.5 8h7" stroke={accentGrad} strokeWidth="2.6" />
          <path
            d="M11.5 41h25l-1.8-3.8H13.3L11.5 41z"
            fill={accentGrad}
            stroke={rimColor}
            strokeWidth="1.2"
          />
          <path
            d="M14 37.2v-5.5c-4-2-5.5-7.5-2.8-11 2.8-3.5 8.5-2 12.8 3.2 4.3-5.2 10-6.7 12.8-3.2 2.7 3.5 1.2 9-2.8 11v5.5H14z"
            fill={bodyGrad}
            stroke={rimColor}
            strokeWidth="1.3"
          />
          <path
            d="M19.5 19.5c0-3.5 2-5.8 4.5-5.8s4.5 2.3 4.5 5.8c0 2.6-2 5.4-4.5 7.4-2.5-2-4.5-4.8-4.5-7.4z"
            fill={gemGrad}
            stroke={accentGrad}
            strokeWidth="1.2"
          />
          <path d="M14.5 32.8h19" stroke={accentGrad} strokeWidth="2.2" />
          <ellipse cx="22.8" cy="18" rx="1.6" ry="2.3" fill="#ffffff" opacity="0.45" />
        </g>
      )}
    </svg>
  );
};

export const ChessGame: React.FC<ChessGameProps> = ({
  companionName,
  externalMoveRequest,
  onExternalMoveResult,
  onConfirmStagedVoiceMove,
  onCancelStagedVoiceMove,
  onLiveCommentary,
  isMicActive = false,
  onToggleMic,
}) => {
  const [state, setState] = useState<ChessState>(() => createInitialChessState());
  const [pastStates, setPastStates] = useState<ChessState[]>([]);
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [difficulty, setDifficulty] = useState<CanonicalChessDifficulty>(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem('myraa_chess_difficulty');
        if (saved) {
          return normalizeDifficulty(saved as CanonicalChessDifficulty);
        }
      }
    } catch {
      // Ignore storage access errors in restricted iframes
    }
    return 'advanced';
  });
  const [voiceCommentaryEnabled, setVoiceCommentaryEnabled] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem('myraa_chess_voice_commentary');
        if (saved === 'false') return false;
      }
    } catch {
      // Ignore storage access errors
    }
    return true;
  });
  const [timeControl, setTimeControl] = useState<TimeControlId>(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem('myraa_chess_time_control');
        if (saved === '3+2' || saved === '5+0' || saved === '10+0' || saved === 'unlimited') {
          return saved;
        }
      }
    } catch {
      // Ignore storage access errors
    }
    return '5+0';
  });
  const [playerTimeMs, setPlayerTimeMs] = useState<number>(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem('myraa_chess_time_control') as TimeControlId | null;
        if (saved && TIME_CONTROLS[saved]) return TIME_CONTROLS[saved].initialMs;
      }
    } catch {
      // Ignore storage access errors
    }
    return TIME_CONTROLS['5+0'].initialMs;
  });
  const [aiTimeMs, setAiTimeMs] = useState<number>(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem('myraa_chess_time_control') as TimeControlId | null;
        if (saved && TIME_CONTROLS[saved]) return TIME_CONTROLS[saved].initialMs;
      }
    } catch {
      // Ignore storage access errors
    }
    return TIME_CONTROLS['5+0'].initialMs;
  });
  const [timedOutBy, setTimedOutBy] = useState<'player' | 'ai' | null>(null);
  const [resignedBy, setResignedBy] = useState<'player' | null>(null);
  const [dismissedGameOver, setDismissedGameOver] = useState(false);
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const [rightTab, setRightTab] = useState<'controls' | 'review'>('controls');
  const [linePreview, setLinePreview] = useState<LinePreviewState | null>(null);
  const [aiCoachReport, setAiCoachReport] = useState<AiCoachReport | null>(null);
  const [isAnalyzingGame, setIsAnalyzingGame] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [selected, setSelected] = useState<SquareCoord | null>(null);
  const [hintMove, setHintMove] = useState<ChessMove | null>(null);
  const [pendingPromoMoves, setPendingPromoMoves] = useState<ChessMove[] | null>(null);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [thinkingPhrase, setThinkingPhrase] = useState<string>('Thinking...');
  const [pgnCopied, setPgnCopied] = useState(false);
  const [selectedHistoryMove, setSelectedHistoryMove] = useState<{
    ply: number;
    move: ChessMove;
  } | null>(null);
  const [lastPlayerEval, setLastPlayerEval] = useState<{
    to: SquareCoord;
    eval: MoveEvaluation;
  } | null>(null);
  const [companionComment, setCompanionComment] = useState<string>(
    `Your move! Tap a piece or tell ${companionName} e.g. "Myraa, move your knight to f3".`
  );
  const [stagedVoiceMove, setStagedVoiceMove] = useState<{
    id: string;
    move: ChessMove;
    spoken: string;
  } | null>(null);
  const [eloState, setEloState] = useState<MyraaEloState>(() => loadMyraaEloState());
  const [focusOnMove, setFocusOnMove] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem('myraa_chess_focus_on_move');
        if (saved === 'false') return false;
      }
    } catch {
      // Ignore storage access errors
    }
    return true;
  });

  const aiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handledReqIdRef = useRef<string | null>(null);
  const lastAnimatedLenRef = useRef<number>(0);
  const pieceLayerRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const squareButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const moveHistoryContainerRef = useRef<HTMLDivElement | null>(null);
  const analyzedGameKeyRef = useRef<string | null>(null);
  const ratedGameKeyRef = useRef<string | null>(null);

  const aiColor: PieceColor = playerColor === 'w' ? 'b' : 'w';
  const status = useMemo(() => getChessGameStatus(state), [state]);
  const legalMoves = useMemo(() => getLegalMoves(state), [state]);
  const isGameOver =
    status === 'checkmate' ||
    status === 'stalemate' ||
    status === 'draw' ||
    timedOutBy !== null ||
    resignedBy !== null;
  const lastMove = state.history[state.history.length - 1] || null;

  // Interactive Match Review, PV Line Preview & Evaluation Bar state
  const timelineStates = useMemo(() => [...pastStates, state], [pastStates, state]);
  const effectivePly =
    reviewPly !== null ? Math.max(0, Math.min(reviewPly, state.history.length)) : state.history.length;
  const isPreviewingLine = linePreview !== null;
  const isReviewing = isPreviewingLine || (reviewPly !== null && effectivePly < state.history.length);
  const baseReviewState = timelineStates[effectivePly] ?? state;
  const displayState = isPreviewingLine
    ? linePreview.states[linePreview.stepIdx + 1] ?? baseReviewState
    : baseReviewState;
  const displayStatus = useMemo(() => getChessGameStatus(displayState), [displayState]);
  const displayLastMove = isPreviewingLine
    ? linePreview.moves[linePreview.stepIdx] ?? null
    : displayState.history[displayState.history.length - 1] || null;
  const displayCheckedKing =
    displayStatus === 'check' || displayStatus === 'checkmate'
      ? findKing(displayState.board, displayState.turn)
      : null;
  const displayMaterialEdge = useMemo(
    () => computeMaterialAdvantage(displayState),
    [displayState]
  );
  const activeOpening = useMemo(
    () => detectOpeningName(baseReviewState.history.map((m) => m.san)),
    [baseReviewState.history]
  );
  const evalWhiteCp = useMemo(() => evaluateWhiteAdvantageCp(displayState), [displayState]);
  const matchReviewStats = useMemo(
    () => computeMatchReviewStats(state.history, playerColor),
    [state.history, playerColor]
  );

  // Full Post-Game Engine Analysis (computed when game ends)
  const postGameAnalysis = useMemo(() => {
    if (!isGameOver || state.history.length === 0) return null;
    return analyzeCompletedGame(timelineStates, state.history, playerColor);
  }, [isGameOver, timelineStates, state.history, playerColor]);

  const resultLabel = useMemo(() => {
    if (resignedBy === 'player') return `${companionName} won by resignation`;
    if (timedOutBy === 'ai') return 'You won on time';
    if (timedOutBy === 'player') return `${companionName} won on time`;
    if (status === 'checkmate') {
      return state.turn === aiColor ? 'You won by checkmate' : `${companionName} won by checkmate`;
    }
    if (status === 'stalemate' || status === 'draw') return 'Game drawn';
    return 'In progress';
  }, [resignedBy, timedOutBy, status, state.turn, aiColor, companionName]);

  const whiteEvalBarPct = useMemo(() => {
    if (evalWhiteCp >= 50000) return 100;
    if (evalWhiteCp <= -50000) return 0;
    const winProb = 1 / (1 + Math.exp(-0.004 * evalWhiteCp));
    return Math.max(4, Math.min(96, Math.round(winProb * 100)));
  }, [evalWhiteCp]);

  const evalDisplayLabel = useMemo(() => {
    if (evalWhiteCp >= 50000) return '+M';
    if (evalWhiteCp <= -50000) return '-M';
    const pawns = evalWhiteCp / 100;
    if (Math.abs(pawns) < 0.1) return '0.0';
    return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
  }, [evalWhiteCp]);

  const selectedLegalMoves = useMemo(() => {
    if (!selected || isReviewing) return [];
    return legalMoves.filter((m) => m.from.r === selected.r && m.from.c === selected.c);
  }, [legalMoves, selected, isReviewing]);

  // Active chess clock interval (ticks once the opening move is played)
  useEffect(() => {
    if (timeControl === 'unlimited' || isGameOver || state.history.length === 0) {
      return;
    }

    let lastTick = Date.now();
    const isPlayerTurn = state.turn === playerColor;

    const intervalId = setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;

      if (isPlayerTurn) {
        setPlayerTimeMs((prev) => {
          const next = Math.max(0, prev - delta);
          if (next === 0) {
            setTimedOutBy('player');
            setIsAiThinking(false);
            if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
            gameAudio.playLose();
            setCompanionComment(`Time out! ${companionName} wins on the clock. Rematch?`);
            if (voiceCommentaryEnabled) {
              onLiveCommentary?.({
                priority: 'high',
                kind: 'game_over',
                summaryForMyraa: `The user ran out of time and ${companionName} won on the clock! Tease gently and ask for a rematch.`,
              });
            }
          }
          return next;
        });
      } else {
        setAiTimeMs((prev) => {
          const next = Math.max(0, prev - delta);
          if (next === 0) {
            setTimedOutBy('ai');
            setIsAiThinking(false);
            if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
            gameAudio.playWin();
            setCompanionComment(`${companionName} ran out of time! You win on the clock!`);
            if (voiceCommentaryEnabled) {
              onLiveCommentary?.({
                priority: 'high',
                kind: 'game_over',
                summaryForMyraa: `${companionName} ran out of time and the user won on the clock! Congratulate them playfully.`,
              });
            }
          }
          return next;
        });
      }
    }, 100);

    return () => clearInterval(intervalId);
  }, [
    timeControl,
    isGameOver,
    state.history.length,
    state.turn,
    playerColor,
    companionName,
    voiceCommentaryEnabled,
    onLiveCommentary,
  ]);

  // Smooth 60fps piece glide animation whenever a new move is committed live
  useLayoutEffect(() => {
    if (reviewPly !== null) return;
    if (state.history.length <= lastAnimatedLenRef.current) {
      lastAnimatedLenRef.current = state.history.length;
      return;
    }
    lastAnimatedLenRef.current = state.history.length;
    if (!lastMove) return;

    const toVisRow = (r: number) => (flipped ? 7 - r : r);
    const toVisCol = (c: number) => (flipped ? 7 - c : c);

    const key = `${lastMove.to.r}-${lastMove.to.c}`;
    const pieceEl = pieceLayerRefs.current.get(key);
    if (pieceEl && typeof pieceEl.animate === 'function') {
      const dx = (toVisCol(lastMove.from.c) - toVisCol(lastMove.to.c)) * 100;
      const dy = (toVisRow(lastMove.from.r) - toVisRow(lastMove.to.r)) * 100;
      pieceEl.animate(
        [
          { transform: `translate3d(${dx}%, ${dy}%, 0) scale(1.06)` },
          { transform: 'translate3d(0, 0, 0) scale(1)' },
        ],
        {
          duration: 290,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        }
      );
    }

    // Also glide Rook smoothly when castling
    if (lastMove.isCastleKing || lastMove.isCastleQueen) {
      const rookRow = lastMove.to.r;
      const rookFromCol = lastMove.isCastleKing ? 7 : 0;
      const rookToCol = lastMove.isCastleKing ? 5 : 3;
      const rookEl = pieceLayerRefs.current.get(`${rookRow}-${rookToCol}`);
      if (rookEl && typeof rookEl.animate === 'function') {
        const rDx = (toVisCol(rookFromCol) - toVisCol(rookToCol)) * 100;
        rookEl.animate(
          [
            { transform: `translate3d(${rDx}%, 0, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: 310,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          }
        );
      }
    }
  }, [state.history.length, lastMove, flipped, reviewPly]);

  // Focus-on-move: only center inside the board container if internal scrollbars exist (never shake/scroll outer page)
  const focusSquareInBoardContainer = useCallback((sq: SquareCoord | null | undefined) => {
    if (!sq) return;
    const squareEl = squareButtonRefs.current.get(`${sq.r}-${sq.c}`);
    const container = boardContainerRef.current;
    if (!squareEl || !container) return;

    const hasInternalScroll =
      container.scrollHeight > container.clientHeight + 4 ||
      container.scrollWidth > container.clientWidth + 4;

    if (!hasInternalScroll) return;

    const containerRect = container.getBoundingClientRect();
    const sqRect = squareEl.getBoundingClientRect();
    const targetLeft =
      container.scrollLeft +
      (sqRect.left - containerRect.left) -
      (container.clientWidth - sqRect.width) / 2;
    const targetTop =
      container.scrollTop +
      (sqRect.top - containerRect.top) -
      (container.clientHeight - sqRect.height) / 2;

    if (typeof container.scrollTo === 'function') {
      container.scrollTo({
        left: Math.max(0, targetLeft),
        top: Math.max(0, targetTop),
        behavior: 'smooth',
      });
    }
  }, []);

  useEffect(() => {
    if (!focusOnMove) return;
    const targetSq = stagedVoiceMove?.move.to ?? displayLastMove?.to;
    if (!targetSq) return;

    const rafId = window.requestAnimationFrame(() => {
      focusSquareInBoardContainer(targetSq);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [focusOnMove, displayLastMove, stagedVoiceMove, effectivePly, flipped, focusSquareInBoardContainer]);

  // Execute a legal player move, evaluate move quality (Brilliant/Great/Best/Miss/Blunder), and play audio
  const commitMove = useCallback(
    (move: ChessMove, fromAi = false) => {
      const evaluation = !fromAi ? evaluatePlayerMove(state, move) : null;
      const annotatedMove: ChessMove = evaluation
        ? {
            ...move,
            quality: evaluation.quality,
            qualitySymbol: evaluation.symbol,
            bestSan: evaluation.bestSan,
            bestFrom: evaluation.bestFrom,
            bestTo: evaluation.bestTo,
          }
        : move;

      setPastStates((prev) => [...prev, state]);
      const nextState = makeChessMove(state, annotatedMove);
      setState(nextState);
      setReviewPly(null);
      setDismissedGameOver(false);
      setSelected(null);
      setHintMove(null);
      setPendingPromoMoves(null);

      // Award time increment upon completing a move
      const inc = TIME_CONTROLS[timeControl].incrementMs;
      if (!fromAi && timeControl !== 'unlimited' && inc > 0 && state.history.length > 0) {
        setPlayerTimeMs((prev) => prev + inc);
      }

      if (evaluation) {
        setLastPlayerEval({ to: move.to, eval: evaluation });
      }

      const spokenDesc = describeChessMoveForSpeech(move);
      const nextStatus = getChessGameStatus(nextState);
      if (nextStatus === 'checkmate') {
        if (nextState.turn === aiColor) gameAudio.playWin();
        else gameAudio.playLose();
        setCompanionComment(
          nextState.turn === aiColor
            ? `Checkmate! Brilliant finish — you beat ${companionName}!`
            : `Checkmate! ${companionName} takes this round. Ready for a rematch?`
        );
        if (voiceCommentaryEnabled) {
          const text =
            nextState.turn === aiColor
              ? `Checkmate with ${spokenDesc}! What a sharp winning finish — you completely outplayed me!`
              : `Checkmate with ${move.san}! That wraps up this round — ready for a rematch?`;
          onLiveCommentary?.({
            priority: 'high',
            kind: 'game_over',
            summaryForMyraa:
              nextState.turn === aiColor
                ? `The user just delivered CHECKMATE with ${spokenDesc} (${move.san}) and beat ${companionName} on ${difficulty} mode! Congratulate them genuinely.`
                : `Checkmate! ${companionName} won with ${move.san}.`,
            spokenFallbackText: text,
          });
        }
      } else if (nextStatus === 'stalemate' || nextStatus === 'draw') {
        gameAudio.playDraw();
        setCompanionComment('Game drawn by stalemate/draw rule! Well played.');
        if (voiceCommentaryEnabled) {
          onLiveCommentary?.({
            priority: 'high',
            kind: 'game_over',
            summaryForMyraa: `The chess game ended in a draw (${nextStatus}) after ${spokenDesc} (${move.san}). Comment warmly on the drawn battle.`,
            spokenFallbackText: `That ends in a draw after ${spokenDesc}! Hard-fought game.`,
          });
        }
      } else if (nextStatus === 'check') {
        gameAudio.playCheck();
        setCompanionComment(
          fromAi
            ? `${companionName} played ${move.san} — Check!`
            : evaluation
            ? `${evaluation.symbol} ${evaluation.label}! ${evaluation.blunderOrOpportunity}`
            : `${move.san} puts ${companionName} in check.`
        );
        if (!fromAi && voiceCommentaryEnabled) {
          const isFlawedCheck =
            evaluation &&
            (evaluation.quality === 'blunder' ||
              evaluation.quality === 'mistake' ||
              evaluation.quality === 'miss');
          const detailLine = evaluation
            ? `${evaluation.blunderOrOpportunity} ${evaluation.tacticalAdvice}`
            : '';
          onLiveCommentary?.({
            priority: 'high',
            kind: 'player_move',
            summaryForMyraa: `User just played ${spokenDesc} (${move.san}), putting ${companionName} in CHECK (${evaluation?.label || 'Check'}). Tactical analysis: ${
              evaluation?.blunderOrOpportunity || ''
            } Advice: ${evaluation?.tacticalAdvice || ''}${
              isFlawedCheck && evaluation?.bestSan
                ? ` Note: ${evaluation.bestSpoken || evaluation.bestSan} (${evaluation.bestSan}) was actually stronger.`
                : ''
            } Analyze this move aloud, note whether the check is strong or risky, and give brief tactical advice.`,
            spokenFallbackText: `Nice check with ${spokenDesc}! ${detailLine}`,
          });
        }
      } else {
        if (move.promotion) gameAudio.playPromote();
        else if (move.isCastleKing || move.isCastleQueen) gameAudio.playCastle();
        else if (move.captured) gameAudio.playCapture();
        else gameAudio.playMove();

        if (fromAi) {
          setCompanionComment(`${companionName} played ${move.san}. Your turn!`);
        } else if (evaluation) {
          const isSevere =
            evaluation.quality === 'blunder' ||
            evaluation.quality === 'mistake' ||
            evaluation.quality === 'miss';
          const isInaccuracy = evaluation.quality === 'inaccuracy';
          const isBrilliantOrGreat =
            evaluation.quality === 'brilliant' || evaluation.quality === 'great';

          setCompanionComment(
            isSevere
              ? `${evaluation.symbol} ${move.san} (${evaluation.label}) — ${evaluation.blunderOrOpportunity}`
              : `${evaluation.summary} ${evaluation.blunderOrOpportunity}`
          );

          if (voiceCommentaryEnabled) {
            const betterRef =
              (isSevere || isInaccuracy) && evaluation.bestSan !== move.san
                ? ` Stronger alternative was ${evaluation.bestSpoken || evaluation.bestSan} (${evaluation.bestSan}).`
                : '';
            const moveSummaryPrompt = isSevere
              ? `User played ${spokenDesc} (${move.san}) — classified as a ${evaluation.label} (lost ~${Math.max(
                  1,
                  Math.round(evaluation.cpLoss / 100)
                )} pawns). Specific issue: ${evaluation.blunderOrOpportunity}${betterRef} Tactical advice: ${evaluation.tacticalAdvice} Call out the specific blunder/missed opportunity and share this tactical advice aloud in Myraa's warm coach-opponent voice.`
              : isInaccuracy
              ? `User played ${spokenDesc} (${move.san}) — slight Inaccuracy. Analysis: ${evaluation.blunderOrOpportunity}${betterRef} Tactical advice: ${evaluation.tacticalAdvice} Mention the minor slip and give brief tactical advice aloud.`
              : isBrilliantOrGreat
              ? `User played a ${evaluation.label} move: ${spokenDesc} (${move.san})! Tactical highlight: ${evaluation.blunderOrOpportunity} Advice: ${evaluation.tacticalAdvice} Praise the specific tactic aloud and give a quick follow-up tip.`
              : `User played ${spokenDesc} (${move.san}) (${evaluation.label}). Position note: ${evaluation.blunderOrOpportunity} Tactical advice: ${evaluation.tacticalAdvice} Briefly analyze the move they just played and share this tactical advice aloud.`;

            const fallbackSpoken = isSevere
              ? `Careful with ${spokenDesc} — ${evaluation.blunderOrOpportunity} ${evaluation.tacticalAdvice}`
              : isInaccuracy
              ? `${spokenDesc} works, though ${evaluation.blunderOrOpportunity} ${evaluation.tacticalAdvice}`
              : isBrilliantOrGreat
              ? `Awesome ${evaluation.label.toLowerCase()} move with ${spokenDesc}! ${evaluation.blunderOrOpportunity} ${evaluation.tacticalAdvice}`
              : `${spokenDesc} — ${evaluation.blunderOrOpportunity} ${evaluation.tacticalAdvice}`;

            onLiveCommentary?.({
              priority: 'high',
              kind: 'player_move',
              summaryForMyraa: moveSummaryPrompt,
              spokenFallbackText: fallbackSpoken,
            });
          }
        } else {
          setCompanionComment(`You played ${move.san}. ${companionName} is thinking...`);
        }
      }
    },
    [state, aiColor, companionName, timeControl, difficulty, voiceCommentaryEnabled, onLiveCommentary]
  );

  // Trigger Myraa's AI turn with Opening Book support + natural thinking cadence
  useEffect(() => {
    if (isGameOver || state.turn !== aiColor) {
      setIsAiThinking(false);
      return;
    }

    const historySans = state.history.map((m) => m.san);
    const hasBookReply = Boolean(lookupOpeningBookMove(historySans, legalMoves, difficulty));

    setIsAiThinking(true);
    setThinkingPhrase(
      hasBookReply
        ? 'Recalling opening theory...'
        : difficulty === 'expert'
        ? 'Calculating deep variations...'
        : THINKING_PHRASES[state.history.length % THINKING_PHRASES.length]
    );

    // Book theory replies smoothly (~750ms); deeper tactical search pauses naturally
    const baseDelay = hasBookReply
      ? 700 + Math.random() * 300
      : legalMoves.length <= 1
      ? 750
      : difficulty === 'beginner'
      ? 950 + Math.random() * 350
      : difficulty === 'intermediate'
      ? 1150 + Math.random() * 450
      : difficulty === 'advanced'
      ? 1300 + Math.random() * 450
      : 1450 + Math.random() * 450;

    aiTimerRef.current = setTimeout(() => {
      const selection = chooseChessAiMoveWithBook(state, difficulty);
      setIsAiThinking(false);
      if (selection) {
        const aiMove = selection.move;
        const aiEval = evaluatePlayerMove(state, aiMove);
        const annotatedAiMove: ChessMove = {
          ...aiMove,
          quality: aiEval.quality,
          qualitySymbol: aiEval.symbol,
          bestSan: aiEval.bestSan,
          bestFrom: aiEval.bestFrom,
          bestTo: aiEval.bestTo,
          isBook: selection.isBookMove,
          openingName: selection.openingName,
          eco: selection.eco,
        };
        setPastStates((prev) => [...prev, state]);
        const nextState = makeChessMove(state, annotatedAiMove);
        setState(nextState);
        setReviewPly(null);
        setSelected(null);
        setHintMove(null);

        const inc = TIME_CONTROLS[timeControl].incrementMs;
        if (timeControl !== 'unlimited' && inc > 0 && state.history.length > 0) {
          setAiTimeMs((prev) => prev + inc);
        }

        // If Myraa captured directly on the square holding player's previous badge, clear it cleanly
        setLastPlayerEval((prev) =>
          prev && prev.to.r === aiMove.to.r && prev.to.c === aiMove.to.c ? null : prev
        );

        const spokenAiDesc = describeChessMoveForSpeech(aiMove);
        const aiSlipped =
          aiEval.quality === 'blunder' ||
          aiEval.quality === 'mistake' ||
          aiEval.quality === 'miss';
        const nextStatus = getChessGameStatus(nextState);

        if (nextStatus === 'checkmate') {
          gameAudio.playLose();
          setCompanionComment(`Checkmate! ${companionName} wins with ${aiMove.san}. Rematch?`);
          if (voiceCommentaryEnabled) {
            onLiveCommentary?.({
              priority: 'high',
              kind: 'game_over',
              summaryForMyraa: `${companionName} just delivered CHECKMATE with ${spokenAiDesc} (${aiMove.san}) on ${difficulty} mode! Celebrate warmly and invite a rematch or Post-Game Analysis.`,
              spokenFallbackText: `Checkmate with ${spokenAiDesc}! What a battle — ready for a rematch?`,
            });
          }
        } else if (nextStatus === 'stalemate' || nextStatus === 'draw') {
          gameAudio.playDraw();
          setCompanionComment(`Draw after ${aiMove.san}! Solid defense.`);
          if (voiceCommentaryEnabled) {
            onLiveCommentary?.({
              priority: 'high',
              kind: 'game_over',
              summaryForMyraa: `The game is a draw after ${companionName} played ${spokenAiDesc} (${aiMove.san}). Comment warmly on the draw.`,
              spokenFallbackText: `Game drawn after ${spokenAiDesc}! Bahut tight defence tha.`,
            });
          }
        } else if (nextStatus === 'check') {
          gameAudio.playCheck();
          setCompanionComment(`${companionName} played ${aiMove.san} — Check! Your turn.`);
          if (voiceCommentaryEnabled) {
            onLiveCommentary?.({
              priority: 'high',
              kind: 'ai_move',
              summaryForMyraa: `${companionName} just played ${spokenAiDesc} (${aiMove.san}) — CHECK! Warn the user playfully to protect their King.`,
              spokenFallbackText: `Check with ${spokenAiDesc}! Apna King bachao!`,
            });
          }
        } else {
          if (aiMove.promotion) gameAudio.playPromote();
          else if (aiMove.isCastleKing || aiMove.isCastleQueen) gameAudio.playCastle();
          else if (aiMove.captured) gameAudio.playCapture();
          else gameAudio.playMove();

          if (aiSlipped) {
            setCompanionComment(
              `Oops! Maine ${aiMove.san} chal ke ${aiEval.label.toLowerCase()} kar diya (${aiEval.bestSan} better tha)! Your turn.`
            );
            if (voiceCommentaryEnabled) {
              onLiveCommentary?.({
                priority: 'high',
                kind: 'ai_move',
                summaryForMyraa: `${companionName} just played ${spokenAiDesc} (${aiMove.san}), which was actually a ${aiEval.label} (${aiEval.bestSan} was better). Admit playfully out loud that you made a mistake here and see if they notice!`,
                spokenFallbackText: `Oops! Maine ${spokenAiDesc} chal ke galti kar di — ${aiEval.bestSan} better tha. Dekhte hain tum pakad paate ho ya nahi!`,
              });
            }
          } else {
            setCompanionComment(
              selection.isBookMove && selection.openingName
                ? `${companionName} played ${aiMove.san} (${selection.openingName} · Book). Your turn!`
                : aiEval.quality === 'inaccuracy'
                ? `${companionName} played ${aiMove.san} (slight inaccuracy — ${aiEval.bestSan} was sharper). Your turn!`
                : `${companionName} played ${aiMove.san}. Your turn!`
            );
            if (voiceCommentaryEnabled) {
              const isSignificant =
                Boolean(aiMove.captured && aiMove.captured !== 'p') ||
                aiEval.quality === 'brilliant' ||
                aiEval.quality === 'great' ||
                (selection.isBookMove && nextState.history.length <= 2);
              const fallbackAiLine =
                selection.isBookMove && selection.openingName
                  ? `Main ${spokenAiDesc} khel rahi hoon — ${selection.openingName} line!`
                  : aiMove.captured
                  ? `${spokenAiDesc} capture! Ab game aur interesting ho gaya.`
                  : aiMove.isCastleKing || aiMove.isCastleQueen
                  ? `King safe kar liya ${spokenAiDesc} se — ab tumhari baari!`
                  : `Maine ${spokenAiDesc} khela — dekhte hain tumhara reply kya hota hai.`;
              onLiveCommentary?.({
                priority: isSignificant ? 'high' : 'normal',
                kind: 'ai_move',
                summaryForMyraa: selection.isBookMove && selection.openingName
                  ? `${companionName} played ${spokenAiDesc} (${aiMove.san}) in the ${selection.openingName}. Mention the opening or plan in 1 short sentence.`
                  : aiMove.captured
                  ? `${companionName} just captured with ${spokenAiDesc} (${aiMove.san}). Comment playfully in 1 brief sentence.`
                  : `${companionName} played ${spokenAiDesc} (${aiMove.san})${
                      aiEval.quality === 'inaccuracy' ? ` (a slight inaccuracy; ${aiEval.bestSan} was sharper)` : ''
                    }. Share 1 short lively thought on your reply.`,
                spokenFallbackText: fallbackAiLine,
              });
            }
          }
        }
      }
    }, baseDelay);

    return () => {
      if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    };
  }, [
    state,
    aiColor,
    difficulty,
    isGameOver,
    companionName,
    legalMoves,
    timeControl,
    voiceCommentaryEnabled,
    onLiveCommentary,
  ]);

  // Handle voice-driven move commands from Myraa (stage for aloud confirmation, execute, or cancel)
  useEffect(() => {
    if (!externalMoveRequest || handledReqIdRef.current === externalMoveRequest.id) return;
    handledReqIdRef.current = externalMoveRequest.id;

    if (externalMoveRequest.mode === 'cancel') {
      setStagedVoiceMove(null);
      setCompanionComment('Voice move cancelled. Your turn!');
      gameAudio.playClick();
      onExternalMoveResult?.(externalMoveRequest.id, true, 'Cancelled staged voice move.');
      return;
    }

    if (isGameOver) {
      setStagedVoiceMove(null);
      onExternalMoveResult?.(
        externalMoveRequest.id,
        false,
        'The chess game is already over. Start a new game first.'
      );
      return;
    }
    if (state.turn !== playerColor) {
      onExternalMoveResult?.(
        externalMoveRequest.id,
        false,
        `Wait a moment, it is currently ${companionName}'s turn.`
      );
      return;
    }

    if (externalMoveRequest.mode === 'execute') {
      const reparsed = externalMoveRequest.move
        ? parseVoiceOrTextMove(state, externalMoveRequest.move)
        : null;
      const targetMove =
        stagedVoiceMove &&
        (!externalMoveRequest.move ||
          externalMoveRequest.move === stagedVoiceMove.move.san ||
          reparsed?.san === stagedVoiceMove.move.san)
          ? stagedVoiceMove.move
          : reparsed;

      if (!targetMove) {
        setStagedVoiceMove(null);
        onExternalMoveResult?.(
          externalMoveRequest.id,
          false,
          `"${externalMoveRequest.move}" is not a legal chess move right now.`
        );
        return;
      }

      const spoken = describeChessMoveForSpeech(targetMove);
      setStagedVoiceMove(null);
      setReviewPly(null);
      setLinePreview(null);
      commitMove(targetMove, false);
      onExternalMoveResult?.(
        externalMoveRequest.id,
        true,
        `Executed ${targetMove.san} (${spoken}) on the chessboard.`,
        { san: targetMove.san, spokenDescription: spoken }
      );
      return;
    }

    // Default: stage move on the board and await aloud user confirmation
    const parsed = parseVoiceOrTextMove(state, externalMoveRequest.move);
    if (!parsed) {
      setCompanionComment(
        `Could not find legal move "${externalMoveRequest.move}". Try saying e.g. "knight to f3" or "e4".`
      );
      onExternalMoveResult?.(
        externalMoveRequest.id,
        false,
        `"${externalMoveRequest.move}" is not a legal chess move right now.`
      );
      return;
    }

    const spoken = describeChessMoveForSpeech(parsed);
    setReviewPly(null);
    setLinePreview(null);
    setSelected(null);
    setHintMove(null);
    setStagedVoiceMove({ id: externalMoveRequest.id, move: parsed, spoken });
    setCompanionComment(
      `Confirm voice move: ${parsed.san} (${spoken})? Say "Yes" to play or "No" to cancel.`
    );
    gameAudio.playClick();
    onExternalMoveResult?.(
      externalMoveRequest.id,
      true,
      `Staged ${parsed.san} (${spoken}) on the chessboard.`,
      { san: parsed.san, spokenDescription: spoken }
    );
  }, [
    externalMoveRequest,
    isGameOver,
    state,
    playerColor,
    companionName,
    stagedVoiceMove,
    commitMove,
    onExternalMoveResult,
  ]);

  const handleSquareClick = (r: number, c: number) => {
    if (isReviewing || isGameOver || isAiThinking || state.turn !== playerColor || pendingPromoMoves) {
      return;
    }

    const clickedMoves = selectedLegalMoves.filter((m) => m.to.r === r && m.to.c === c);
    if (clickedMoves.length > 0) {
      setStagedVoiceMove(null);
      if (clickedMoves.length > 1 && clickedMoves[0].promotion) {
        setPendingPromoMoves(clickedMoves);
        return;
      }
      commitMove(clickedMoves[0], false);
      return;
    }

    const piece = state.board[r][c];
    if (piece && piece.color === playerColor) {
      if (selected && selected.r === r && selected.c === c) {
        setSelected(null);
      } else {
        setSelected({ r, c });
        gameAudio.playClick();
      }
    } else {
      setSelected(null);
    }
  };

  const runPostGameAnalysis = useCallback(async () => {
    if (!postGameAnalysis) return;
    setIsAnalyzingGame(true);
    setCoachError(null);
    try {
      const openingLabel = activeOpening
        ? `${activeOpening.eco} ${activeOpening.name}`
        : 'Custom / Unclassified';
      const payload = {
        companionName,
        resultSummary: resultLabel,
        playerColor,
        difficulty,
        timeControl,
        pgn: postGameAnalysis.pgn,
        openingName: openingLabel,
        accuracyPlayer: matchReviewStats.player.accuracy,
        accuracyAi: matchReviewStats.ai.accuracy,
        keyMoments: postGameAnalysis.keyMoments.map((m) => ({
          ply: m.ply,
          san: m.san,
          isPlayerMove: m.isPlayerMove,
          label: m.label,
          motif: m.motif,
          evalBeforeCp: m.evalBeforeCp,
          evalAfterCp: m.evalAfterCp,
          cpLoss: m.cpLoss,
          betterLineText: m.betterLineText,
          playedLineText: m.playedLineText,
        })),
      };

      const res = await fetch('/api/chess/post-game-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not generate coach review.');
      }
      setAiCoachReport(data.analysis as AiCoachReport);
    } catch (err: any) {
      setCoachError(err?.message || 'Myraa coach analysis unavailable right now.');
    } finally {
      setIsAnalyzingGame(false);
    }
  }, [
    postGameAnalysis,
    activeOpening,
    companionName,
    resultLabel,
    playerColor,
    difficulty,
    timeControl,
    matchReviewStats.player.accuracy,
    matchReviewStats.ai.accuracy,
  ]);

  // Automatically ask Myraa to analyze a finished game once per match
  useEffect(() => {
    if (!isGameOver || !postGameAnalysis) return;
    const gameKey = `${postGameAnalysis.pgn}|${resultLabel}`;
    if (analyzedGameKeyRef.current === gameKey) return;
    analyzedGameKeyRef.current = gameKey;
    runPostGameAnalysis();
  }, [isGameOver, postGameAnalysis, resultLabel, runPostGameAnalysis]);

  // Adjust Myraa's dynamic Elo rating & W/L/D stats strictly once per completed game
  useEffect(() => {
    if (!isGameOver || state.history.length === 0) return;
    const matchKey = `${state.history.map((m) => m.san).join('|')}|${resultLabel}`;
    if (ratedGameKeyRef.current === matchKey) return;
    ratedGameKeyRef.current = matchKey;

    let outcome: 'ai_win' | 'player_win' | 'draw' = 'draw';
    if (resignedBy === 'player' || timedOutBy === 'player') {
      outcome = 'ai_win';
    } else if (timedOutBy === 'ai') {
      outcome = 'player_win';
    } else if (status === 'checkmate') {
      outcome = state.turn === aiColor ? 'player_win' : 'ai_win';
    } else {
      outcome = 'draw';
    }

    setEloState((prev) => {
      const updated = applyChessMatchEloUpdate(prev, difficulty, outcome);
      saveMyraaEloState(updated);
      return updated;
    });
  }, [
    isGameOver,
    state.history,
    state.turn,
    status,
    resignedBy,
    timedOutBy,
    aiColor,
    difficulty,
    resultLabel,
  ]);

  const handleResetElo = () => {
    const fresh = createDefaultEloState();
    setEloState(fresh);
    saveMyraaEloState(fresh);
    gameAudio.playClick();
  };

  const handleNewGame = (
    newPlayerColor: PieceColor = playerColor,
    tcOverride: TimeControlId = timeControl
  ) => {
    if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    lastAnimatedLenRef.current = 0;
    analyzedGameKeyRef.current = null;
    ratedGameKeyRef.current = null;
    setPlayerColor(newPlayerColor);
    setFlipped(newPlayerColor === 'b');
    setState(createInitialChessState());
    setPastStates([]);
    setSelected(null);
    setHintMove(null);
    setStagedVoiceMove(null);
    setPendingPromoMoves(null);
    setLastPlayerEval(null);
    setTimedOutBy(null);
    setResignedBy(null);
    setDismissedGameOver(false);
    setReviewPly(null);
    setLinePreview(null);
    setAiCoachReport(null);
    setCoachError(null);
    setIsAnalyzingGame(false);
    setRightTab('controls');
    setPlayerTimeMs(TIME_CONTROLS[tcOverride].initialMs);
    setAiTimeMs(TIME_CONTROLS[tcOverride].initialMs);
    setIsAiThinking(false);
    setCompanionComment(
      newPlayerColor === 'w'
        ? `New match! You play White — make your opening move.`
        : `New match! You play Black — ${companionName} opens as White.`
    );
    gameAudio.playClick();
  };

  const handleSelectTimeControl = (tc: TimeControlId) => {
    setTimeControl(tc);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('myraa_chess_time_control', tc);
      } catch {
        // Ignore storage errors
      }
    }
    handleNewGame(playerColor, tc);
  };

  const handleUndo = () => {
    if (pastStates.length === 0 || isAiThinking || timedOutBy !== null || resignedBy !== null) return;
    let targetIdx = pastStates.length - 1;
    while (targetIdx > 0 && pastStates[targetIdx].turn !== playerColor) {
      targetIdx--;
    }
    const restored = pastStates[targetIdx];
    lastAnimatedLenRef.current = restored.history.length;
    analyzedGameKeyRef.current = null;
    setState(restored);
    setPastStates(pastStates.slice(0, targetIdx));
    setSelected(null);
    setHintMove(null);
    setStagedVoiceMove(null);
    setPendingPromoMoves(null);
    setLastPlayerEval(null);
    setReviewPly(null);
    setLinePreview(null);
    setAiCoachReport(null);
    setCoachError(null);
    setResignedBy(null);
    setDismissedGameOver(false);
    setCompanionComment('Move undone. Your turn!');
    gameAudio.playClick();
  };

  const handleHint = () => {
    if (isReviewing || isGameOver || state.turn !== playerColor || isAiThinking) return;
    const best = chooseChessAiMove(state, 'expert');
    if (best) {
      setHintMove(best);
      setSelected(best.from);
      setCompanionComment(`Hint: Consider ${best.san}.`);
      gameAudio.playClick();
    }
  };

  const handleResign = () => {
    if (isGameOver || state.history.length === 0) return;
    if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    setStagedVoiceMove(null);
    setIsAiThinking(false);
    setResignedBy('player');
    setDismissedGameOver(false);
    gameAudio.playLose();
    setCompanionComment(`You resigned. Open Post-Game Analysis to review blunders & better lines!`);
    if (voiceCommentaryEnabled) {
      onLiveCommentary?.({
        priority: 'high',
        kind: 'game_over',
        summaryForMyraa: `The user just resigned the chess game! React warmly in 1 brief sentence and suggest checking Post-Game Analysis together.`,
        spokenFallbackText: `Koina! Post-Game Analysis kholo — saath mein dekhte hain kahan game palta.`,
      });
    }
  };

  const handleJumpToPly = (ply: number | null) => {
    setLinePreview(null);
    if (ply === null || ply >= state.history.length) {
      lastAnimatedLenRef.current = state.history.length;
      setReviewPly(null);
      if (state.history.length > 0) {
        setSelectedHistoryMove({
          ply: state.history.length,
          move: state.history[state.history.length - 1],
        });
      } else {
        setSelectedHistoryMove(null);
      }
    } else {
      const clamped = Math.max(0, ply);
      setReviewPly(clamped);
      setSelected(null);
      setHintMove(null);
      if (clamped > 0) {
        setSelectedHistoryMove({ ply: clamped, move: state.history[clamped - 1] });
      } else {
        setSelectedHistoryMove(null);
      }
    }
    gameAudio.playClick();
  };

  const handlePreviewBetterLine = (moment: GameMomentAnalysis, stepIdx = 0) => {
    if (moment.betterLineMoves.length === 0) {
      handleJumpToPly(moment.ply);
      return;
    }
    const clampedStep = Math.max(0, Math.min(stepIdx, moment.betterLineMoves.length - 1));
    setReviewPly(moment.ply);
    setLinePreview({
      ply: moment.ply,
      moves: moment.betterLineMoves,
      states: moment.betterLineStates,
      stepIdx: clampedStep,
      lineText: moment.betterLineText,
    });
    gameAudio.playClick();
  };

  const handleSelectDifficulty = (lvl: CanonicalChessDifficulty) => {
    setDifficulty(lvl);
    gameAudio.playClick();
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('myraa_chess_difficulty', lvl);
      } catch {
        // Ignore storage errors
      }
    }
    if (voiceCommentaryEnabled) {
      onLiveCommentary?.({
        priority: 'high',
        kind: 'difficulty_change',
        summaryForMyraa: `The user switched Chess difficulty to ${lvl.toUpperCase()} mode. Give a short, playful 1-sentence reaction matching that skill tier!`,
        spokenFallbackText: `Challenge accepted! Ab ${lvl} mode mein khelte hain.`,
      });
    }
  };

  const handleToggleVoiceCommentary = () => {
    const next = !voiceCommentaryEnabled;
    setVoiceCommentaryEnabled(next);
    gameAudio.playClick();
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('myraa_chess_voice_commentary', String(next));
      } catch {
        // Ignore storage errors
      }
    }
  };

  const handleToggleFocusOnMove = () => {
    const next = !focusOnMove;
    setFocusOnMove(next);
    gameAudio.playClick();
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('myraa_chess_focus_on_move', String(next));
      } catch {
        // Ignore storage errors
      }
    }
    if (next) {
      const targetSq = stagedVoiceMove?.move.to ?? displayLastMove?.to;
      if (targetSq) {
        window.requestAnimationFrame(() => focusSquareInBoardContainer(targetSq));
      }
    }
  };

  const rowOrder = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const colOrder = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const movePairs: Array<{ num: number; white?: ChessMove; black?: ChessMove }> = [];
  for (let i = 0; i < state.history.length; i += 2) {
    movePairs.push({
      num: Math.floor(i / 2) + 1,
      white: state.history[i],
      black: state.history[i + 1],
    });
  }

  // Keep move history scrolled to the latest move automatically
  useEffect(() => {
    const el = moveHistoryContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
    setSelectedHistoryMove(null);
  }, [state.history.length]);

  const handleCopyPgn = async () => {
    if (movePairs.length === 0) return;
    const pgn = movePairs
      .map((p) => `${p.num}. ${p.white?.san || ''}${p.black ? ` ${p.black.san}` : ''}`.trim())
      .join(' ');
    try {
      await navigator.clipboard.writeText(pgn);
      setPgnCopied(true);
      gameAudio.playClick();
      setTimeout(() => setPgnCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const currentAiElo = eloState.ratings[difficulty];
  const currentTierStats = eloState.stats[difficulty];
  const totalTierGames =
    currentTierStats.wins + currentTierStats.losses + currentTierStats.draws;
  const activeLastEloDelta =
    eloState.lastMatch && eloState.lastMatch.difficulty === difficulty
      ? eloState.lastMatch
      : null;

  const difficultyLabelMap: Record<CanonicalChessDifficulty, string> = {
    beginner: 'Beginner',
    intermediate: 'Normal',
    advanced: 'Advanced',
    expert: 'Expert',
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[auto_minmax(0,1fr)] gap-3.5 lg:gap-4 items-stretch w-full max-w-[1160px] mx-auto">
      {/* LEFT CARD: Regal Crystalline Amethyst & Marble Board Container */}
      <div className="rounded-[22px] bg-[#070b1f]/95 border border-indigo-400/45 p-3 shadow-[0_14px_45px_rgba(2,6,23,0.9),0_0_28px_rgba(99,102,241,0.2)] flex flex-col justify-between gap-2 shrink-0 mx-auto lg:mx-0">
        {/* Top Row: Myraa Player Strip (Fixed Height = zero shift) */}
        <div className="h-8 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-500 via-indigo-600 to-cyan-500 flex items-center justify-center font-bold text-xs text-white ring-2 ring-purple-300/60 shadow-[0_0_16px_rgba(168,85,247,0.65)] shrink-0">
              {companionName[0]}
            </div>
            <span className="text-[13px] font-semibold text-white truncate">
              {companionName} ({aiColor === 'w' ? 'White' : 'Black'})
            </span>
            <Crown
              className={`w-3.5 h-3.5 shrink-0 ${
                state.turn === aiColor && !isGameOver
                  ? 'text-fuchsia-400 fill-fuchsia-400 drop-shadow-[0_0_6px_rgba(232,121,249,0.8)]'
                  : 'text-fuchsia-400/45 fill-fuchsia-400/35'
              }`}
            />
            <span
              className="px-1.5 py-0.5 rounded-md bg-purple-500/15 border border-purple-400/35 text-[10px] font-mono font-bold text-purple-200 tabular-nums shrink-0"
              title={`${companionName} Elo (${currentTierStats.wins}W-${currentTierStats.draws}D-${currentTierStats.losses}L)`}
            >
              {currentAiElo}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-0.5 max-w-[90px] overflow-hidden justify-end">
              {(aiColor === 'w' ? displayState.capturedByWhite : displayState.capturedByBlack).map((pt, idx) => (
                <ChessPieceSvg key={idx} type={pt} color={playerColor} className="w-4 h-4" />
              ))}
              {(aiColor === 'w' ? displayMaterialEdge > 0 : displayMaterialEdge < 0) && (
                <span className="text-[11px] font-mono tabular-nums text-emerald-400 ml-0.5">
                  +{Math.abs(displayMaterialEdge)}
                </span>
              )}
            </div>
            <div
              className={`w-[72px] h-7 rounded-lg font-mono text-xs font-bold tabular-nums flex items-center justify-center gap-1 transition-colors ${
                timedOutBy === 'ai' || (aiTimeMs > 0 && aiTimeMs < 20000 && state.turn === aiColor && !isGameOver)
                  ? 'bg-rose-500/20 border border-rose-400/60 text-rose-200'
                  : state.turn === aiColor && !isGameOver
                  ? 'bg-purple-500/20 border border-purple-300/50 text-white'
                  : 'bg-[#0e1538]/80 border border-indigo-400/20 text-slate-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-slate-200 shrink-0" />
              <span>{timeControl === 'unlimited' ? '∞' : formatChessClock(aiTimeMs)}</span>
            </div>
          </div>
        </div>

        {/* Center Row: Sleek Eval Bar + Ornate Gold-Framed Crystalline Marble 8x8 Board */}
        <div className="flex items-stretch gap-2">
          {/* Sleek Vertical Evaluation Bar */}
          <div
            className="w-2 sm:w-2.5 self-stretch rounded-full overflow-hidden border border-indigo-400/35 bg-[#121636] relative flex flex-col justify-between shrink-0"
            title={`Position Evaluation: ${evalDisplayLabel}`}
          >
            <div
              className={`absolute inset-x-0 ${
                flipped ? 'top-0' : 'bottom-0'
              } bg-gradient-to-t from-sky-200 to-white transition-all duration-300 ease-out`}
              style={{ height: `${whiteEvalBarPct}%` }}
            />
          </div>

          {/* 8x8 Marble Chessboard + Coordinate Frame (Zero Viewport Shake) */}
          <div
            ref={boardContainerRef}
            className="relative shrink-0 flex flex-col"
          >
            <div className="flex items-stretch">
              {/* Left Rank Gutter (8..1) */}
              <div className="w-4 sm:w-[18px] flex flex-col justify-around py-1 select-none pointer-events-none">
                {rowOrder.map((r) => (
                  <span
                    key={`rank-${r}`}
                    className="text-[11px] font-bold text-slate-200/90 text-center leading-none"
                  >
                    {RANKS[r]}
                  </span>
                ))}
              </div>

              {/* Ornate Burnished Gold Filigree Frame */}
              <div className="relative p-[3px] rounded-[8px] bg-gradient-to-br from-amber-300/80 via-amber-500/75 to-amber-700/85 shadow-[0_0_24px_rgba(245,158,11,0.25),inset_0_1px_1px_rgba(255,255,255,0.45)]">
                <div className="grid grid-cols-[repeat(8,minmax(0,1fr))] grid-rows-[repeat(8,minmax(0,1fr))] w-[min(76vw,calc(100dvh-280px),418px)] h-[min(76vw,calc(100dvh-280px),418px)] min-w-[244px] min-h-[244px] rounded-[5px] overflow-hidden select-none bg-[#120e2f]">
                  {rowOrder.map((r) =>
                    colOrder.map((c) => {
                      const isLight = (r + c) % 2 === 0;
                      const piece = displayState.board[r][c];
                      const isSelected = !isReviewing && selected?.r === r && selected?.c === c;
                      const legalTarget = !isReviewing
                        ? selectedLegalMoves.find((m) => m.to.r === r && m.to.c === c)
                        : undefined;
                      const isLastMoveFrom =
                        displayLastMove?.from.r === r && displayLastMove?.from.c === c;
                      const isLastMoveTo =
                        displayLastMove?.to.r === r && displayLastMove?.to.c === c;
                      const isLastMove = isLastMoveFrom || isLastMoveTo;
                      const isCheckedKing =
                        displayCheckedKing?.r === r && displayCheckedKing?.c === c;
                      const isHintSq =
                        !isReviewing &&
                        ((hintMove?.from.r === r && hintMove?.from.c === c) ||
                          (hintMove?.to.r === r && hintMove?.to.c === c));
                      const isStagedFrom =
                        !isReviewing &&
                        stagedVoiceMove?.move.from.r === r &&
                        stagedVoiceMove?.move.from.c === c;
                      const isStagedTo =
                        !isReviewing &&
                        stagedVoiceMove?.move.to.r === r &&
                        stagedVoiceMove?.move.to.c === c;

                      const showBestSuggestion =
                        !isPreviewingLine &&
                        displayLastMove &&
                        displayLastMove.bestFrom &&
                        displayLastMove.bestTo &&
                        (displayLastMove.quality === 'inaccuracy' ||
                          displayLastMove.quality === 'mistake' ||
                          displayLastMove.quality === 'miss' ||
                          displayLastMove.quality === 'blunder') &&
                        ((displayLastMove.bestFrom.r === r && displayLastMove.bestFrom.c === c) ||
                          (displayLastMove.bestTo.r === r && displayLastMove.bestTo.c === c));

                      const evalBadge = isPreviewingLine
                        ? null
                        : displayLastMove &&
                          displayLastMove.quality &&
                          displayLastMove.to.r === r &&
                          displayLastMove.to.c === c
                        ? {
                            quality: displayLastMove.quality,
                            symbol:
                              displayLastMove.qualitySymbol ||
                              QUALITY_STYLES[displayLastMove.quality].symbol,
                            label: QUALITY_STYLES[displayLastMove.quality].label,
                            playedSan: displayLastMove.san,
                          }
                        : !isReviewing &&
                          lastPlayerEval &&
                          lastPlayerEval.to.r === r &&
                          lastPlayerEval.to.c === c
                        ? lastPlayerEval.eval
                        : null;

                      const lastMoveIsAi = displayLastMove?.color === aiColor;
                      const marbleBgStyle: React.CSSProperties = isLight
                        ? {
                            backgroundImage:
                              (r + c * 3) % 2 === 0
                                ? 'radial-gradient(ellipse at 24% 26%, rgba(255,255,255,0.72) 0%, transparent 56%), linear-gradient(28deg, transparent 42%, rgba(188,144,122,0.22) 47%, rgba(255,255,255,0.36) 49%, transparent 54%), linear-gradient(135deg, #efe7f3 0%, #dcd0e5 44%, #ece0ea 74%, #cfc0dc 100%)'
                                : 'radial-gradient(ellipse at 76% 70%, rgba(255,255,255,0.68) 0%, transparent 54%), linear-gradient(148deg, transparent 43%, rgba(186,142,126,0.2) 47%, rgba(255,255,255,0.34) 50%, transparent 54%), linear-gradient(145deg, #ebe2ef 0%, #d8cae2 48%, #ede0e8 78%, #d1c2dd 100%)',
                            boxShadow: 'inset 0 0 0 0.5px rgba(251,191,36,0.22)',
                          }
                        : {
                            backgroundImage:
                              (r * 3 + c) % 2 === 0
                                ? 'radial-gradient(ellipse at 30% 25%, rgba(124,58,237,0.36) 0%, transparent 58%), linear-gradient(124deg, transparent 43%, rgba(167,139,250,0.2) 47%, rgba(56,189,248,0.12) 51%, transparent 55%), linear-gradient(142deg, #2b1d60 0%, #1d1447 46%, #342370 78%, #150f36 100%)'
                                : 'radial-gradient(ellipse at 74% 72%, rgba(79,70,229,0.36) 0%, transparent 56%), linear-gradient(36deg, transparent 42%, rgba(139,92,246,0.18) 47%, rgba(56,189,248,0.12) 50%, transparent 55%), linear-gradient(135deg, #261957 0%, #19113f 48%, #2e1f66 80%, #130d32 100%)',
                            boxShadow: 'inset 0 0 0 0.5px rgba(251,191,36,0.18)',
                          };

                      const isAnimatedDest =
                        !isReviewing &&
                        (isLastMoveTo ||
                          (displayLastMove &&
                            (displayLastMove.isCastleKing || displayLastMove.isCastleQueen) &&
                            r === displayLastMove.to.r &&
                            c === (displayLastMove.isCastleKing ? 5 : 3)));

                      return (
                        <button
                          key={`${r}-${c}`}
                          ref={(el) => {
                            const sqKey = `${r}-${c}`;
                            if (el) squareButtonRefs.current.set(sqKey, el);
                            else squareButtonRefs.current.delete(sqKey);
                          }}
                          type="button"
                          onClick={() => handleSquareClick(r, c)}
                          style={marbleBgStyle}
                          className={`relative flex items-center justify-center w-full h-full min-w-0 min-h-0 p-0 border-0 transition-opacity duration-150 ${
                            isReviewing ? 'cursor-default' : 'cursor-pointer'
                          } focus:outline-none ${
                            isAnimatedDest ? 'z-20' : evalBadge ? 'z-10' : 'z-0'
                          }`}
                          aria-label={`Square ${FILES[c]}${RANKS[r]}`}
                        >
                          {/* Glowing Cyan Highlight on Last Move */}
                          {isLastMove && (
                            <span
                              className={`absolute inset-0 pointer-events-none transition-opacity duration-200 ${
                                isPreviewingLine
                                  ? isLastMoveTo
                                    ? 'bg-emerald-400/35 ring-2 ring-inset ring-emerald-300 shadow-[inset_0_0_16px_rgba(52,211,153,0.6)]'
                                    : 'bg-emerald-400/20 ring-1 ring-inset ring-emerald-300/60'
                                  : isLastMoveTo
                                  ? lastMoveIsAi
                                    ? 'bg-cyan-400/28 ring-2 ring-inset ring-cyan-300 shadow-[inset_0_0_18px_rgba(34,211,238,0.68)]'
                                    : 'bg-cyan-400/24 ring-2 ring-inset ring-cyan-200 shadow-[inset_0_0_16px_rgba(34,211,238,0.58)]'
                                  : 'bg-cyan-400/14 ring-1 ring-inset ring-cyan-300/45'
                              }`}
                            />
                          )}

                          {showBestSuggestion && (
                            <span className="absolute inset-0.5 rounded-sm border-2 border-dashed border-emerald-400/90 bg-emerald-400/18 pointer-events-none" />
                          )}

                          {isSelected && (
                            <span className="absolute inset-0 bg-cyan-400/38 ring-2 ring-inset ring-cyan-200 pointer-events-none" />
                          )}
                          {isHintSq && !isSelected && (
                            <span className="absolute inset-0 bg-emerald-400/40 ring-2 ring-inset ring-emerald-200 pointer-events-none" />
                          )}
                          {(isStagedFrom || isStagedTo) && (
                            <span
                              className={`absolute inset-0 pointer-events-none ${
                                isStagedTo
                                  ? 'bg-emerald-400/40 ring-2 ring-inset ring-emerald-300'
                                  : 'bg-emerald-400/22 ring-2 ring-inset ring-dashed ring-emerald-300/80'
                              }`}
                            />
                          )}
                          {isCheckedKing && (
                            <span className="absolute inset-0 bg-rose-500/45 ring-2 ring-inset ring-rose-400 pointer-events-none" />
                          )}

                          {/* Jeweled SVG Piece */}
                          {piece && (
                            <div
                              ref={(el) => {
                                const sqKey = `${r}-${c}`;
                                if (el) pieceLayerRefs.current.set(sqKey, el);
                                else pieceLayerRefs.current.delete(sqKey);
                              }}
                              className="w-full h-full flex items-center justify-center pointer-events-none will-change-transform"
                            >
                              <ChessPieceSvg type={piece.type} color={piece.color} />
                            </div>
                          )}

                      {/* Move Quality Badge */}
                      {evalBadge && (
                        <span
                          title={`${evalBadge.label} (${evalBadge.playedSan})`}
                          className={`absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full border text-[9px] font-extrabold leading-none flex items-center justify-center shadow-md pointer-events-none ${
                            QUALITY_STYLES[evalBadge.quality].badgeBg
                          } ${QUALITY_STYLES[evalBadge.quality].badgeText}`}
                        >
                          {evalBadge.symbol}
                        </span>
                      )}

                      {/* Legal Target Indicators */}
                      {legalTarget && !piece && (
                        <span
                          className={`w-3 h-3 rounded-full pointer-events-none ${
                            isLight ? 'bg-indigo-900/35' : 'bg-cyan-300/45'
                          }`}
                        />
                      )}
                      {legalTarget && piece && (
                        <span className="absolute inset-1 rounded-full border-[3px] border-cyan-300/70 pointer-events-none" />
                      )}
                    </button>
                  );
                })
              )}
                </div>
              </div>
            </div>

            {/* Bottom File Gutter (a..h) */}
            <div className="flex items-center mt-0.5 select-none pointer-events-none">
              <div className="w-4 sm:w-[18px] shrink-0" />
              <div className="flex-1 grid grid-cols-8">
                {colOrder.map((c) => (
                  <span
                    key={`file-${c}`}
                    className="text-[11px] font-bold text-slate-200/90 text-center leading-tight"
                  >
                    {FILES[c]}
                  </span>
                ))}
              </div>
            </div>

            {/* Pawn Promotion Picker Overlay */}
            {pendingPromoMoves && !isReviewing && (
              <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center rounded-xl z-30">
                <div className="bg-[#0e1535] border border-cyan-400/40 rounded-2xl p-4 flex flex-col items-center gap-3 shadow-2xl">
                  <span className="text-xs font-semibold text-slate-200">Promote Pawn To:</span>
                  <div className="flex items-center gap-2">
                    {pendingPromoMoves.map((m) => (
                      <button
                        key={m.promotion}
                        type="button"
                        onClick={() => commitMove(m, false)}
                        className="w-12 h-12 rounded-xl bg-slate-800 hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-400 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <ChessPieceSvg type={m.promotion || 'q'} color={playerColor} className="w-8 h-8" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Game Over Overlay */}
            {isGameOver && !dismissedGameOver && !isReviewing && (
              <div className="absolute inset-0 bg-[#050817]/80 backdrop-blur-sm flex items-center justify-center rounded-xl z-30 p-4">
                <div className="bg-[#0b1230] border border-indigo-400/40 rounded-2xl p-5 text-center max-w-xs space-y-3 shadow-2xl">
                  <Trophy className="w-8 h-8 text-amber-400 mx-auto" />
                  <h4 className="text-base font-bold text-slate-100">
                    {resignedBy === 'player'
                      ? `${companionName} Won by Resignation`
                      : timedOutBy === 'ai'
                      ? 'You Won on Time!'
                      : timedOutBy === 'player'
                      ? `${companionName} Won on Time`
                      : status === 'checkmate'
                      ? state.turn === aiColor
                        ? 'You Won by Checkmate!'
                        : `${companionName} Won by Checkmate`
                      : 'Game Drawn'}
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-xs bg-[#070b1e] border border-indigo-400/20 rounded-xl p-2.5">
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase">Your Acc · Elo</div>
                      <div className="text-sm font-bold font-mono text-emerald-400 tabular-nums">
                        {matchReviewStats.player.accuracy}% · {eloState.playerElo}
                        {eloState.lastMatch && eloState.lastMatch.playerDelta !== 0 && (
                          <span
                            className={`ml-1 text-[11px] ${
                              eloState.lastMatch.playerDelta > 0
                                ? 'text-emerald-300'
                                : 'text-rose-400'
                            }`}
                          >
                            ({eloState.lastMatch.playerDelta > 0
                              ? `+${eloState.lastMatch.playerDelta}`
                              : eloState.lastMatch.playerDelta})
                          </span>
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase">
                        {companionName} ({difficultyLabelMap[difficulty]})
                      </div>
                      <div className="text-sm font-bold font-mono text-cyan-400 tabular-nums">
                        {matchReviewStats.ai.accuracy}% · {currentAiElo}
                        {activeLastEloDelta && activeLastEloDelta.aiDelta !== 0 && (
                          <span
                            className={`ml-1 text-[11px] ${
                              activeLastEloDelta.aiDelta > 0
                                ? 'text-emerald-300'
                                : 'text-rose-400'
                            }`}
                          >
                            ({activeLastEloDelta.aiDelta > 0
                              ? `+${activeLastEloDelta.aiDelta}`
                              : activeLastEloDelta.aiDelta})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300">{companionComment}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDismissedGameOver(true);
                        setRightTab('review');
                        const firstBlunder = postGameAnalysis?.keyMoments.find(
                          (m) => m.isPlayerMove && (m.quality === 'blunder' || m.quality === 'miss' || m.quality === 'mistake')
                        );
                        handleJumpToPly(
                          firstBlunder ? firstBlunder.ply : state.history.length > 0 ? 1 : 0
                        );
                      }}
                      className="py-2 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Post-Game Analysis</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNewGame(playerColor)}
                      className="py-2 px-3 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 hover:brightness-110 text-slate-950 font-semibold text-xs transition-all cursor-pointer"
                    >
                      Play Again
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Row: User Player Strip (Fixed Height = zero shift) */}
        <div className="h-8 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-600 flex items-center justify-center font-bold text-xs text-slate-950 ring-2 ring-cyan-300/65 shadow-[0_0_12px_rgba(45,212,191,0.45)] shrink-0">
              S
            </div>
            <span className="text-[13px] font-semibold text-white truncate">
              You ({playerColor === 'w' ? 'White' : 'Black'})
            </span>
            <Crown
              className={`w-3.5 h-3.5 shrink-0 ${
                state.turn === playerColor && !isGameOver
                  ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.75)]'
                  : 'text-amber-400/45 fill-amber-400/35'
              }`}
            />
            <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-mono font-bold text-emerald-200 tabular-nums shrink-0">
              {eloState.playerElo}
            </span>
            {isPreviewingLine ? (
              <button
                type="button"
                onClick={() => setLinePreview(null)}
                className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 text-[10px] font-semibold cursor-pointer hover:bg-emerald-500/30 truncate"
              >
                Exit Preview
              </button>
            ) : (
              isReviewing && (
                <button
                  type="button"
                  onClick={() => handleJumpToPly(null)}
                  className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-semibold cursor-pointer hover:bg-amber-500/30 truncate"
                >
                  Live
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-0.5 max-w-[90px] overflow-hidden justify-end">
              {(playerColor === 'w' ? displayState.capturedByWhite : displayState.capturedByBlack).map((pt, idx) => (
                <ChessPieceSvg key={idx} type={pt} color={aiColor} className="w-3.5 h-3.5" />
              ))}
              {(playerColor === 'w' ? displayMaterialEdge > 0 : displayMaterialEdge < 0) && (
                <span className="text-[11px] font-mono tabular-nums text-emerald-400 ml-0.5">
                  +{Math.abs(displayMaterialEdge)}
                </span>
              )}
            </div>
            <div
              className={`w-[72px] h-7 rounded-lg border font-mono text-xs font-bold tabular-nums flex items-center justify-center gap-1 transition-colors ${
                timedOutBy === 'player' ||
                (playerTimeMs > 0 && playerTimeMs < 20000 && state.turn === playerColor && !isGameOver)
                  ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                  : state.turn === playerColor && !isGameOver
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                  : 'bg-[#10183c]/80 border-indigo-400/20 text-slate-300'
              }`}
            >
              <Clock className="w-3 h-3 text-indigo-300 shrink-0" />
              <span>{timeControl === 'unlimited' ? '∞' : formatChessClock(playerTimeMs)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: Myraa Says + Portrait, Game Info, Quick Controls, Status/Moves, Quick Games */}
      <div className="min-w-0 flex flex-col justify-between gap-2.5">
        {rightTab === 'review' ? (
          /* FULL MATCH REVIEW & POST-GAME ANALYSIS DRAWER PANEL (Fixed height so board stays rock-steady) */
          <div className="rounded-[22px] bg-[#0a102a]/92 border border-cyan-400/35 p-3.5 flex flex-col gap-2.5 h-full max-h-[560px] shadow-[0_14px_40px_rgba(2,6,23,0.75)]">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-indigo-400/20 shrink-0">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-white">Post-Game Analysis &amp; Move Review</h3>
              </div>
              <div className="flex items-center gap-1.5">
                {state.history.length > 0 && (
                  <div className="flex items-center gap-0.5 mr-1">
                    <button
                      type="button"
                      onClick={() => handleJumpToPly(0)}
                      disabled={effectivePly === 0}
                      className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 disabled:opacity-35 cursor-pointer"
                      title="Start"
                    >
                      <ChevronFirst className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleJumpToPly(effectivePly - 1)}
                      disabled={effectivePly === 0}
                      className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 disabled:opacity-35 cursor-pointer"
                      title="Previous move"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleJumpToPly(
                          effectivePly + 1 >= state.history.length ? null : effectivePly + 1
                        )
                      }
                      disabled={!isReviewing}
                      className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 disabled:opacity-35 cursor-pointer"
                      title="Next move"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleJumpToPly(null)}
                      disabled={!isReviewing}
                      className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 disabled:opacity-35 cursor-pointer"
                      title="Live board"
                    >
                      <ChevronLast className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setRightTab('controls')}
                  className="px-2.5 py-1 rounded-full bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-xs font-semibold text-indigo-200 cursor-pointer"
                >
                  Back to Board
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1">
              {/* Accuracy Cards */}
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-[#0e1636] border border-emerald-400/25 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>You ({eloState.playerElo})</span>
                    <span className="font-mono">{matchReviewStats.player.totalMoves} mv</span>
                  </div>
                  <div className="text-lg font-extrabold font-mono text-emerald-400 leading-none tabular-nums">
                    {state.history.length > 0 ? `${matchReviewStats.player.accuracy}%` : '--'}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#0e1636] border border-cyan-400/25 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>{companionName} ({currentAiElo})</span>
                    <span className="font-mono">{matchReviewStats.ai.totalMoves} mv</span>
                  </div>
                  <div className="text-lg font-extrabold font-mono text-cyan-400 leading-none tabular-nums">
                    {state.history.length > 0 ? `${matchReviewStats.ai.accuracy}%` : '--'}
                  </div>
                </div>
              </div>

              {isGameOver && postGameAnalysis ? (
                <div className="space-y-2.5">
                  <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-950/60 via-[#0e1638] to-indigo-950/50 border border-cyan-400/35 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-cyan-200 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{companionName}&apos;s Post-Game Report</span>
                      </span>
                      <button
                        type="button"
                        onClick={runPostGameAnalysis}
                        disabled={isAnalyzingGame}
                        className="px-2 py-0.5 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-cyan-300 disabled:opacity-40 cursor-pointer flex items-center gap-1"
                      >
                        <RefreshCw className={`w-2.5 h-2.5 ${isAnalyzingGame ? 'animate-spin' : ''}`} />
                        <span>Re-analyze</span>
                      </button>
                    </div>

                    {isAnalyzingGame && !aiCoachReport && (
                      <div className="flex items-center gap-2 py-2 text-xs text-cyan-200/90">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400 shrink-0" />
                        <span>{companionName} is analyzing blunders &amp; stronger lines...</span>
                      </div>
                    )}

                    {coachError && !aiCoachReport && (
                      <div className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/35 text-[11px] text-rose-200 flex items-center justify-between gap-2">
                        <span className="truncate">{coachError}</span>
                        <button
                          type="button"
                          onClick={runPostGameAnalysis}
                          className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-[10px] font-semibold cursor-pointer"
                        >
                          Retry
                        </button>
                      </div>
                    )}

                    {aiCoachReport && (
                      <div className="space-y-1.5 text-xs">
                        <div className="font-bold text-white">{aiCoachReport.headline}</div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">{aiCoachReport.overallCoachReview}</p>
                        {aiCoachReport.nextGameTip && (
                          <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-200">
                            <span className="font-semibold text-emerald-300">Next Game Focus: </span>
                            {aiCoachReport.nextGameTip}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Key Blunders & Clickable Better Lines */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      <span className="flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-amber-400" />
                        <span>Key Blunders &amp; Better Lines</span>
                      </span>
                      <span className="font-mono text-slate-400">{postGameAnalysis.keyMoments.length} turning points</span>
                    </div>
                    {postGameAnalysis.keyMoments.length === 0 ? (
                      <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-200">
                        Zero major blunders detected! Solid play from start to finish.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {postGameAnalysis.keyMoments.map((moment) => {
                          const style = QUALITY_STYLES[moment.quality];
                          const aiNote = aiCoachReport?.moveNotes?.find((n) => n.ply === moment.ply);
                          return (
                            <div
                              key={moment.ply}
                              className={`p-2.5 rounded-xl border space-y-1 ${
                                effectivePly === moment.ply
                                  ? 'bg-[#131d47] border-cyan-400/60'
                                  : 'bg-[#0d1433] border-indigo-400/20'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleJumpToPly(moment.ply)}
                                  className="flex items-center gap-1.5 text-xs font-mono font-bold text-white hover:text-cyan-300 cursor-pointer"
                                >
                                  <span>
                                    {moment.moveNumber}
                                    {moment.color === 'w' ? '.' : '...'} {moment.san}
                                  </span>
                                  <span className={`px-1 py-0.5 rounded text-[9px] font-bold border leading-none ${style.pillClass}`}>
                                    {style.symbol} {style.label}
                                  </span>
                                </button>
                                <span className="text-[10px] font-mono text-slate-400">
                                  {moment.isPlayerMove ? 'You' : companionName}
                                </span>
                              </div>
                              <div className="text-[10px] font-semibold text-amber-300">{moment.motif}</div>
                              {aiNote?.whyItMatters && (
                                <p className="text-[11px] text-slate-300">{aiNote.whyItMatters}</p>
                              )}
                              {moment.betterLineMoves.length > 0 && (
                                <div className="flex items-center flex-wrap gap-1 text-[10px] font-mono pt-1">
                                  <span className="text-emerald-400 font-sans font-semibold flex items-center gap-0.5">
                                    <Play className="w-2.5 h-2.5 fill-current" />
                                    Better:
                                  </span>
                                  {moment.betterLineMoves.map((mv, sIdx) => (
                                    <React.Fragment key={`${moment.ply}-pv-${sIdx}`}>
                                      {sIdx > 0 && <ArrowRight className="w-2.5 h-2.5 text-slate-600" />}
                                      <button
                                        type="button"
                                        onClick={() => handlePreviewBetterLine(moment, sIdx)}
                                        className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                                          linePreview?.ply === moment.ply && linePreview.stepIdx === sIdx
                                            ? 'bg-emerald-500 text-slate-950 border-emerald-300 font-bold'
                                            : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-500/35'
                                        }`}
                                      >
                                        {mv.san}
                                      </button>
                                    </React.Fragment>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-1 text-[11px]">
                    {(['brilliant', 'great', 'best', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder'] as const).map(
                      (q) => (
                        <div
                          key={q}
                          className="flex items-center justify-between px-2 py-1 rounded-lg bg-[#0d1433] border border-indigo-400/20"
                        >
                          <span className="flex items-center gap-1.5">
                            <span className={`px-1 rounded text-[9px] font-bold border leading-tight ${QUALITY_STYLES[q].pillClass}`}>
                              {QUALITY_STYLES[q].symbol}
                            </span>
                            <span className="text-slate-300">{QUALITY_STYLES[q].label}</span>
                          </span>
                          <span className="font-mono text-[10px] tabular-nums text-slate-400">
                            <span className="text-emerald-300 font-semibold">{matchReviewStats.player.counts[q]}</span>/
                            {matchReviewStats.ai.counts[q]}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Finish or resign the match to unlock {companionName}&apos;s full post-game tactical analysis &amp; suggested better lines.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* STANDARD COCKPIT PANEL MATCHING TARGET CHESS DESIGN */
          <>
            {/* Top Row: Myraa Says Bubble (fixed height!) + Gaming Portrait */}
            <div className="flex items-center gap-3">
              {/* Glowing Violet "Myraa Says 💡" Speech Bubble */}
              <div className="flex-1 min-w-0 h-[136px] rounded-[20px] bg-gradient-to-br from-[#131942]/95 via-[#0f1538]/95 to-[#0b102d]/95 border border-purple-400/50 shadow-[0_0_28px_rgba(168,85,247,0.2)] p-3.5 flex flex-col justify-between relative">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[14px] font-bold text-white">{companionName} Says</span>
                    <Lightbulb className="w-3.5 h-3.5 text-amber-300 fill-amber-300/30" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {lastPlayerEval && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${
                          QUALITY_STYLES[lastPlayerEval.eval.quality].pillClass
                        }`}
                      >
                        {lastPlayerEval.eval.symbol} {lastPlayerEval.eval.label}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleToggleVoiceCommentary}
                      className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                        voiceCommentaryEnabled
                          ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                      title={voiceCommentaryEnabled ? 'Voice commentary On (click to mute)' : 'Voice commentary Off (click to enable)'}
                    >
                      {voiceCommentaryEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                      <span>{voiceCommentaryEnabled ? 'Voice On' : 'Muted'}</span>
                    </button>
                  </div>
                </div>

                {/* Fixed-height text area so long advice never shifts the chessboard */}
                <div className="flex-1 overflow-y-auto pr-1 mt-1.5 flex flex-col justify-center">
                  {stagedVoiceMove && !isGameOver ? (
                    <div className="space-y-1.5">
                      <p className="text-xs text-emerald-200 font-medium leading-snug">
                        Confirm <span className="font-mono font-bold">{stagedVoiceMove.move.san}</span> ({stagedVoiceMove.spoken})?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (onConfirmStagedVoiceMove) onConfirmStagedVoiceMove();
                            else {
                              const mv = stagedVoiceMove.move;
                              setStagedVoiceMove(null);
                              commitMove(mv, false);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-[11px] cursor-pointer"
                        >
                          Yes, Play
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (onCancelStagedVoiceMove) onCancelStagedVoiceMove();
                            else {
                              setStagedVoiceMove(null);
                              setCompanionComment('Voice move cancelled. Your turn!');
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 text-[11px] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[12.5px] sm:text-[13px] text-slate-100 leading-snug">
                      {lastPlayerEval &&
                      (lastPlayerEval.eval.quality === 'blunder' ||
                        lastPlayerEval.eval.quality === 'mistake' ||
                        lastPlayerEval.eval.quality === 'miss')
                        ? `${companionComment} ${lastPlayerEval.eval.tacticalAdvice}`
                        : companionComment}
                    </p>
                  )}
                </div>

                {activeOpening && (
                  <div className="flex items-center gap-1 text-[10px] text-indigo-200/90 truncate pt-1">
                    <BookOpen className="w-3 h-3 text-cyan-300 shrink-0" />
                    <span className="font-mono font-bold text-cyan-300">{activeOpening.eco}</span>
                    <span className="truncate">{activeOpening.name}</span>
                  </div>
                )}
              </div>

              {/* Right: Myraa Headphones Gaming Portrait */}
              <div
                className="relative w-[132px] xl:w-[155px] h-[142px] shrink-0 hidden sm:block overflow-hidden pointer-events-none select-none"
                style={{
                  WebkitMaskImage:
                    'radial-gradient(ellipse 74% 76% at 54% 48%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.68) 76%, rgba(0,0,0,0) 98%)',
                  maskImage:
                    'radial-gradient(ellipse 74% 76% at 54% 48%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.68) 76%, rgba(0,0,0,0) 98%)',
                }}
              >
                <img
                  src="/assets/aistudio/image_0864780e.png"
                  alt={`${companionName} Chess Coach`}
                  draggable={false}
                  className="absolute max-w-none select-none"
                  style={{
                    width: '445%',
                    height: 'auto',
                    left: '-340%',
                    top: '-25%',
                  }}
                />
              </div>
            </div>

            {/* Game Info Card */}
            <div className="rounded-[18px] bg-[#0b1230]/92 border border-sky-400/30 px-3.5 py-2.5 shadow-[0_6px_26px_rgba(56,189,248,0.12)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <span className="text-[13px] font-bold text-white">Game Info</span>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  {totalTierGames > 0 ? `${totalTierGames} matches (${currentTierStats.wins}W-${currentTierStats.draws}D-${currentTierStats.losses}L)` : 'Classic Chess'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-1.5 text-xs">
                {/* Mode / Color */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 w-20 shrink-0">Mode :</span>
                  <div className="flex items-center gap-1.5 flex-1 justify-end">
                    <span className="text-slate-200 font-medium hidden sm:inline">Classic Chess</span>
                    <button
                      type="button"
                      onClick={() => handleNewGame('w')}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium border cursor-pointer ${
                        playerColor === 'w'
                          ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                          : 'bg-[#10183a] border-indigo-400/20 text-slate-400 hover:text-white'
                      }`}
                    >
                      White
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNewGame('b')}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium border cursor-pointer ${
                        playerColor === 'b'
                          ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                          : 'bg-[#10183a] border-indigo-400/20 text-slate-400 hover:text-white'
                      }`}
                    >
                      Black
                    </button>
                  </div>
                </div>

                {/* Time Control */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 w-20 shrink-0">Time :</span>
                  <div className="flex items-center gap-1 flex-1 justify-end flex-wrap">
                    {(['3+2', '5+0', '10+0', 'unlimited'] as const).map((tc) => (
                      <button
                        key={tc}
                        type="button"
                        onClick={() => handleSelectTimeControl(tc)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium border cursor-pointer ${
                          timeControl === tc
                            ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                            : 'bg-[#10183a] border-indigo-400/20 text-slate-400 hover:text-white'
                        }`}
                      >
                        {TIME_CONTROLS[tc].label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Difficulty */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 w-20 shrink-0">Difficulty :</span>
                  <div className="flex items-center gap-1 flex-1 justify-end flex-wrap">
                    {(['beginner', 'intermediate', 'advanced', 'expert'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => handleSelectDifficulty(lvl)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium border cursor-pointer ${
                          difficulty === lvl
                            ? lvl === 'expert'
                              ? 'bg-rose-500/20 border-rose-400/55 text-rose-200'
                              : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                            : 'bg-[#10183a] border-indigo-400/20 text-slate-400 hover:text-white'
                        }`}
                      >
                        {difficultyLabelMap[lvl]} · {eloState.ratings[lvl]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Controls Card */}
            <div className="rounded-[18px] bg-[#0a102a]/90 border border-indigo-400/25 px-3.5 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span className="text-[13px] font-bold text-white">Quick Controls</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFlipped(!flipped)}
                    className="px-2 py-0.5 rounded-md bg-[#11193d] hover:bg-[#192455] border border-indigo-400/25 text-[10px] text-slate-300 flex items-center gap-1 cursor-pointer"
                    title="Flip board perspective"
                  >
                    <ArrowUpDown className="w-3 h-3" />
                    <span>Flip</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleFocusOnMove}
                    className={`px-2 py-0.5 rounded-md border text-[10px] flex items-center gap-1 cursor-pointer ${
                      focusOnMove
                        ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                        : 'bg-[#11193d] border-indigo-400/25 text-slate-400'
                    }`}
                    title="Auto focus board highlights"
                  >
                    <Crosshair className="w-3 h-3" />
                    <span>{focusOnMove ? 'Focus On' : 'Focus Off'}</span>
                  </button>
                  {(eloState.lastMatch !== null || eloState.playerElo !== 1200) && (
                    <button
                      type="button"
                      onClick={handleResetElo}
                      className="text-[10px] text-slate-500 hover:text-cyan-300 cursor-pointer"
                      title="Reset Elo"
                    >
                      Reset Elo
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => handleNewGame(playerColor)}
                  className="py-2 px-3 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 hover:brightness-110 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-[0_0_18px_rgba(56,189,248,0.35)] cursor-pointer transition-all"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>New Game</span>
                </button>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={pastStates.length === 0 || isAiThinking || isGameOver}
                  className="py-2 px-3 rounded-xl bg-[#182252] hover:bg-[#223070] border border-indigo-400/40 text-indigo-100 disabled:opacity-40 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  onClick={handleHint}
                  disabled={isReviewing || isGameOver || state.turn !== playerColor || isAiThinking}
                  className="py-2 px-3 rounded-xl bg-gradient-to-r from-amber-500/85 to-orange-500/85 hover:brightness-110 border border-amber-300/50 text-white disabled:opacity-40 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Hint</span>
                </button>
                <button
                  type="button"
                  onClick={handleResign}
                  disabled={isGameOver || state.history.length === 0}
                  className="py-2 px-3 rounded-xl bg-gradient-to-r from-rose-600/85 to-fuchsia-600/85 hover:brightness-110 border border-rose-400/45 text-white disabled:opacity-40 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Resign</span>
                </button>
              </div>
            </div>

            {/* Split Row: Game Status + Moves (Fixed height = zero shift) */}
            <div className="grid grid-cols-1 sm:grid-cols-[1.1fr_0.9fr] gap-2.5">
              {/* Game Status */}
              <div className="rounded-[18px] bg-[#0a102a]/90 border border-indigo-400/25 px-3.5 py-2.5 h-[88px] flex flex-col justify-between">
                <span className="text-[11px] font-semibold text-slate-300">Game Status</span>
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 ${
                      status === 'check' || status === 'checkmate' || resignedBy || timedOutBy
                        ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                        : isAiThinking
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                        : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                    }`}
                  >
                    {isAiThinking ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Crown className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-bold leading-tight truncate ${
                        status === 'check' || status === 'checkmate' || resignedBy || timedOutBy
                          ? 'text-rose-300'
                          : isAiThinking
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                      }`}
                    >
                      {resignedBy
                        ? 'Resigned'
                        : timedOutBy
                        ? 'Time Out'
                        : status === 'checkmate'
                        ? 'Checkmate!'
                        : status === 'stalemate'
                        ? 'Stalemate'
                        : status === 'check'
                        ? 'Check!'
                        : isAiThinking
                        ? `${companionName}'s Turn`
                        : 'Your Turn'}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {isAiThinking ? thinkingPhrase : isGameOver ? resultLabel : 'Make your move...'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Moves History Compact Box */}
              <div className="rounded-[18px] bg-[#0a102a]/90 border border-indigo-400/25 px-3 py-2 h-[88px] flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1">
                    <span>Moves</span>
                    <span className="text-[10px] font-mono text-slate-400 tabular-nums">({state.history.length})</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {movePairs.length > 0 && (
                      <button
                        type="button"
                        onClick={handleCopyPgn}
                        className="px-1.5 py-0.5 rounded bg-[#121b42] hover:bg-[#1a265c] border border-indigo-400/25 text-[10px] text-slate-300 cursor-pointer flex items-center gap-1"
                        title="Copy PGN"
                      >
                        {pgnCopied ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Copy className="w-2.5 h-2.5" />}
                        <span>PGN</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setRightTab('review')}
                      className="px-1.5 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-[10px] text-cyan-200 font-semibold cursor-pointer"
                    >
                      Review
                    </button>
                  </div>
                </div>

                <div
                  ref={moveHistoryContainerRef}
                  className="flex-1 overflow-y-auto mt-1 pr-1 font-mono text-[11px] tabular-nums space-y-0.5"
                >
                  {movePairs.length === 0 ? (
                    <span className="text-slate-500 italic font-sans text-[11px]">No moves yet (1. e4)</span>
                  ) : (
                    movePairs.map((pair, idx) => {
                      const whitePly = idx * 2 + 1;
                      const blackPly = idx * 2 + 2;
                      return (
                        <div key={pair.num} className="flex items-center gap-2 text-slate-200">
                          <span className="text-slate-500 w-5 shrink-0">{pair.num}.</span>
                          {pair.white && (
                            <button
                              type="button"
                              onClick={() => handleJumpToPly(whitePly)}
                              className={`px-1 rounded cursor-pointer hover:bg-white/10 ${
                                effectivePly === whitePly ? 'bg-cyan-500/25 text-cyan-200 font-bold' : ''
                              }`}
                            >
                              {pair.white.san}
                            </button>
                          )}
                          {pair.black && (
                            <button
                              type="button"
                              onClick={() => handleJumpToPly(blackPly)}
                              className={`px-1 rounded cursor-pointer hover:bg-white/10 text-cyan-300 ${
                                effectivePly === blackPly ? 'bg-cyan-500/25 text-white font-bold' : ''
                              }`}
                            >
                              {pair.black.san}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Quick Games Footer Card */}
            <div className="rounded-[18px] bg-[#0a102a]/90 border border-indigo-400/25 px-3.5 py-2.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Quick Games</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleNewGame(playerColor === 'w' ? 'b' : 'w')}
                  className="py-2 px-3 rounded-xl bg-gradient-to-r from-indigo-600/35 to-purple-600/35 hover:brightness-125 border border-purple-400/40 text-xs font-medium text-white flex items-center justify-center gap-2 cursor-pointer transition-all"
                  title="Swap colors and start a fresh game with Myraa"
                >
                  <Cpu className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span className="truncate">Play with {companionName}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleMic?.()}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    isMicActive
                      ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                      : 'bg-[#11193d] hover:bg-[#192559] border-sky-400/35 text-sky-100'
                  }`}
                  title="Say e.g. 'Myraa, move knight to f3'"
                >
                  <Mic className={`w-3.5 h-3.5 shrink-0 ${isMicActive ? 'text-emerald-300' : 'text-sky-400'}`} />
                  <span className="truncate">{isMicActive ? 'Voice Listening' : 'Voice Move'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRightTab('review')}
                  className="py-2 px-3 rounded-xl bg-[#11193d] hover:bg-[#192559] border border-indigo-400/30 text-xs font-medium text-slate-100 flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="truncate">Post-Game Analysis</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
