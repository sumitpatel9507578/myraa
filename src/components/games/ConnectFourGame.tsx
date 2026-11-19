import React, { useState, useEffect } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { gameAudio } from '../../utils/gameAudio.ts';

const ROWS = 6;
const COLS = 7;
type Disc = 0 | 1 | 2; // 0 empty, 1 player (emerald/amber), 2 Myraa (rose/cyan)

function createBoard(): Disc[][] {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function getDropRow(board: Disc[][], col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r][col] === 0) return r;
  }
  return -1;
}

function checkConnect4Win(board: Disc[][]): { winner: Disc | 'draw' | 0; cells: Array<[number, number]> } {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p === 0) continue;
      for (const [dr, dc] of dirs) {
        const coords: Array<[number, number]> = [[r, c]];
        for (let step = 1; step < 4; step++) {
          const nr = r + dr * step;
          const nc = c + dc * step;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || board[nr][nc] !== p) break;
          coords.push([nr, nc]);
        }
        if (coords.length === 4) return { winner: p, cells: coords };
      }
    }
  }

  if (board[0].every((c) => c !== 0)) return { winner: 'draw', cells: [] };
  return { winner: 0, cells: [] };
}

function chooseConnect4AiCol(board: Disc[][]): number {
  const validCols = Array.from({ length: COLS }, (_, c) => c).filter((c) => getDropRow(board, c) !== -1);
  if (validCols.length === 0) return -1;

  // 1. Immediate win
  for (const col of validCols) {
    const r = getDropRow(board, col);
    board[r][col] = 2;
    const win = checkConnect4Win(board).winner === 2;
    board[r][col] = 0;
    if (win) return col;
  }

  // 2. Block player's immediate win
  for (const col of validCols) {
    const r = getDropRow(board, col);
    board[r][col] = 1;
    const threat = checkConnect4Win(board).winner === 1;
    board[r][col] = 0;
    if (threat) return col;
  }

  // 3. Score center bias + 2/3-in-a-row heuristics avoiding giving player an immediate win above
  let bestScore = -Infinity;
  let bestCol = validCols[0];
  for (const col of validCols) {
    const r = getDropRow(board, col);
    let score = (3 - Math.abs(3 - col)) * 4;

    board[r][col] = 2;
    // Check if dropping here sets up player win right above
    if (r > 0) {
      board[r - 1][col] = 1;
      if (checkConnect4Win(board).winner === 1) score -= 50;
      board[r - 1][col] = 0;
    }
    board[r][col] = 0;

    score += Math.random() * 2;
    if (score > bestScore) {
      bestScore = score;
      bestCol = col;
    }
  }

  return bestCol;
}

export const ConnectFourGame: React.FC<{ companionName: string }> = ({ companionName }) => {
  const [board, setBoard] = useState<Disc[][]>(() => createBoard());
  const [turn, setTurn] = useState<1 | 2>(1);
  const [hoverCol, setHoverCol] = useState<number | null>(null);
  const [scores, setScores] = useState({ player: 0, ai: 0 });

  const { winner, cells } = checkConnect4Win(board);

  useEffect(() => {
    if (winner !== 0 || turn !== 2) return;
    const timer = setTimeout(() => {
      const copy = board.map((row) => [...row]);
      const col = chooseConnect4AiCol(copy);
      if (col !== -1) {
        const row = getDropRow(copy, col);
        copy[row][col] = 2;
        setBoard(copy);
        const res = checkConnect4Win(copy);
        if (res.winner === 2) {
          gameAudio.playLose();
          setScores((s) => ({ ...s, ai: s.ai + 1 }));
        } else if (res.winner === 'draw') {
          gameAudio.playCheck();
        } else {
          gameAudio.playMove();
        }
        setTurn(1);
      }
    }, 520);
    return () => clearTimeout(timer);
  }, [turn, board, winner]);

  const handleColClick = (col: number) => {
    if (winner !== 0 || turn !== 1) return;
    const row = getDropRow(board, col);
    if (row === -1) return;

    const next = board.map((r) => [...r]);
    next[row][col] = 1;
    setBoard(next);

    const res = checkConnect4Win(next);
    if (res.winner === 1) {
      gameAudio.playWin();
      setScores((s) => ({ ...s, player: s.player + 1 }));
    } else if (res.winner === 'draw') {
      gameAudio.playCheck();
    } else {
      gameAudio.playMove();
      setTurn(2);
    }
  };

  const resetGame = () => {
    setBoard(createBoard());
    setTurn(1);
    gameAudio.playClick();
  };

  const isWinningCell = (r: number, c: number) => cells.some(([wr, wc]) => wr === r && wc === c);

  return (
    <div className="flex flex-col items-center gap-3.5 w-full max-w-lg mx-auto">
      {/* Status & Score Header */}
      <div className="w-full flex items-center justify-between px-1 text-xs">
        <div className="flex items-center gap-3 font-mono tabular-nums">
          <span className="text-amber-300 font-semibold">You: {scores.player}</span>
          <span className="text-slate-600">·</span>
          <span className="text-rose-400 font-semibold">{companionName}: {scores.ai}</span>
        </div>
        <span className="font-medium text-slate-200">
          {winner === 1
            ? 'You connected 4!'
            : winner === 2
            ? `${companionName} connected 4!`
            : winner === 'draw'
            ? 'Board full — Draw!'
            : turn === 1
            ? 'Drop a gold disc'
            : `${companionName} is dropping...`}
        </span>
      </div>

      {/* 7x6 Board */}
      <div className="p-3 rounded-2xl bg-[#13294b] border border-blue-900/60 shadow-2xl">
        <div className="grid grid-cols-7 gap-2">
          {board.map((row, rIdx) =>
            row.map((cell, cIdx) => {
              const winCell = isWinningCell(rIdx, cIdx);
              const isColHovered = hoverCol === cIdx && turn === 1 && winner === 0;
              return (
                <button
                  key={`${rIdx}-${cIdx}`}
                  type="button"
                  onMouseEnter={() => setHoverCol(cIdx)}
                  onMouseLeave={() => setHoverCol(null)}
                  onClick={() => handleColClick(cIdx)}
                  className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full transition-all duration-150 cursor-pointer flex items-center justify-center ${
                    cell === 1
                      ? 'bg-amber-400 shadow-[inset_0_-3px_6px_rgba(180,83,9,0.7)]'
                      : cell === 2
                      ? 'bg-rose-500 shadow-[inset_0_-3px_6px_rgba(159,18,57,0.7)]'
                      : isColHovered
                      ? 'bg-slate-900/90 ring-2 ring-amber-400/40'
                      : 'bg-slate-950/95 shadow-inner'
                  } ${winCell ? 'ring-4 ring-white scale-105' : ''}`}
                  aria-label={`Column ${cIdx + 1}`}
                />
              );
            })
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={resetGame}
        className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
      >
        {winner !== 0 ? <Trophy className="w-4 h-4 text-amber-400" /> : <RotateCcw className="w-4 h-4" />}
        <span>{winner !== 0 ? 'Play Again' : 'Reset Board'}</span>
      </button>
    </div>
  );
};
