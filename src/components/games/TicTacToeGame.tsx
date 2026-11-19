import React, { useState, useEffect } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { gameAudio } from '../../utils/gameAudio.ts';

type Cell = 'X' | 'O' | null;
type Difficulty = 'easy' | 'smart';

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkWinner(board: Cell[]): { winner: Cell | 'draw'; line: number[] | null } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', line: null };
  }
  return { winner: null, line: null };
}

function minimaxTtt(board: Cell[], depth: number, isMax: boolean): number {
  const { winner } = checkWinner(board);
  if (winner === 'O') return 10 - depth;
  if (winner === 'X') return depth - 10;
  if (winner === 'draw') return 0;

  let best = isMax ? -Infinity : Infinity;
  for (let i = 0; i < 9; i++) {
    if (board[i] !== null) continue;
    board[i] = isMax ? 'O' : 'X';
    const score = minimaxTtt(board, depth + 1, !isMax);
    board[i] = null;
    best = isMax ? Math.max(best, score) : Math.min(best, score);
  }
  return best;
}

function pickAiMove(board: Cell[], difficulty: Difficulty): number {
  const empty = board.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
  if (empty.length === 0) return -1;
  if (difficulty === 'easy' && Math.random() < 0.55) {
    return empty[Math.floor(Math.random() * empty.length)];
  }
  let bestScore = -Infinity;
  let bestIdx = empty[0];
  for (const idx of empty) {
    board[idx] = 'O';
    const score = minimaxTtt(board, 0, false);
    board[idx] = null;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }
  return bestIdx;
}

export const TicTacToeGame: React.FC<{ companionName: string }> = ({ companionName }) => {
  const [board, setBoard] = useState<Cell[]>(Array(9).fill(null));
  const [isPlayerTurn, setIsPlayerTurn] = useState(true);
  const [difficulty, setDifficulty] = useState<Difficulty>('smart');
  const [scores, setScores] = useState({ player: 0, ai: 0, draws: 0 });

  const { winner, line } = checkWinner(board);

  useEffect(() => {
    if (winner) return;
    if (!isPlayerTurn) {
      const timer = setTimeout(() => {
        const copy = [...board];
        const move = pickAiMove(copy, difficulty);
        if (move !== -1) {
          copy[move] = 'O';
          setBoard(copy);
          const res = checkWinner(copy);
          if (res.winner === 'O') {
            gameAudio.playLose();
            setScores((s) => ({ ...s, ai: s.ai + 1 }));
          } else if (res.winner === 'draw') {
            gameAudio.playCheck();
            setScores((s) => ({ ...s, draws: s.draws + 1 }));
          } else {
            gameAudio.playMove();
          }
          setIsPlayerTurn(true);
        }
      }, 480);
      return () => clearTimeout(timer);
    }
  }, [isPlayerTurn, board, winner, difficulty]);

  const handleCellClick = (idx: number) => {
    if (!isPlayerTurn || winner || board[idx] !== null) return;
    const next = [...board];
    next[idx] = 'X';
    setBoard(next);
    const res = checkWinner(next);
    if (res.winner === 'X') {
      gameAudio.playWin();
      setScores((s) => ({ ...s, player: s.player + 1 }));
    } else if (res.winner === 'draw') {
      gameAudio.playCheck();
      setScores((s) => ({ ...s, draws: s.draws + 1 }));
    } else {
      gameAudio.playMove();
      setIsPlayerTurn(false);
    }
  };

  const resetRound = () => {
    setBoard(Array(9).fill(null));
    setIsPlayerTurn(true);
    gameAudio.playClick();
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-md mx-auto">
      {/* Score Strip */}
      <div className="w-full grid grid-cols-3 gap-2 text-center text-xs font-mono tabular-nums">
        <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
          <span className="text-slate-400 block text-[10px]">You (X)</span>
          <span className="text-lg font-bold text-emerald-400">{scores.player}</span>
        </div>
        <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
          <span className="text-slate-400 block text-[10px]">Draws</span>
          <span className="text-lg font-bold text-slate-300">{scores.draws}</span>
        </div>
        <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
          <span className="text-slate-400 block text-[10px]">{companionName} (O)</span>
          <span className="text-lg font-bold text-cyan-400">{scores.ai}</span>
        </div>
      </div>

      {/* Mode Switch & Status */}
      <div className="w-full flex items-center justify-between text-xs px-1">
        <span className="font-medium text-slate-300">
          {winner === 'X'
            ? 'You win this round!'
            : winner === 'O'
            ? `${companionName} takes this round!`
            : winner === 'draw'
            ? 'Draw round!'
            : isPlayerTurn
            ? 'Your turn (X)'
            : `${companionName} is thinking...`}
        </span>
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-900 border border-slate-800">
          {(['easy', 'smart'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDifficulty(d)}
              className={`px-2.5 py-1 text-[11px] rounded capitalize cursor-pointer ${
                difficulty === d ? 'bg-slate-800 text-cyan-300' : 'text-slate-400'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      {/* 3x3 Board */}
      <div className="grid grid-cols-3 gap-2.5 p-3 rounded-2xl bg-slate-950 border border-slate-800 shadow-xl">
        {board.map((cell, idx) => {
          const isWinningCell = line?.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCellClick(idx)}
              className={`w-24 h-24 sm:w-28 sm:h-28 rounded-xl border text-4xl font-bold flex items-center justify-center transition-all cursor-pointer ${
                isWinningCell
                  ? 'bg-emerald-500/20 border-emerald-400 scale-[1.03]'
                  : 'bg-slate-900/90 hover:bg-slate-800 border-slate-800'
              } ${cell === 'X' ? 'text-emerald-400' : cell === 'O' ? 'text-cyan-400' : 'text-slate-600'}`}
            >
              {cell}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={resetRound}
        className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
      >
        {winner ? <Trophy className="w-4 h-4 text-amber-400" /> : <RotateCcw className="w-4 h-4" />}
        <span>{winner ? 'Play Again' : 'Reset Board'}</span>
      </button>
    </div>
  );
};
