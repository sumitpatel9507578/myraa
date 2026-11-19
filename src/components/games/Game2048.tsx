import React, { useState, useEffect, useCallback } from 'react';
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight, RotateCcw, Trophy } from 'lucide-react';
import { gameAudio } from '../../utils/gameAudio.ts';

type Grid = number[][];
type Dir = 'up' | 'down' | 'left' | 'right';

function createEmptyGrid(): Grid {
  return Array.from({ length: 4 }, () => Array(4).fill(0));
}

function addRandomTile(grid: Grid): Grid {
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return grid;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const next = grid.map((row) => [...row]);
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function init2048(): Grid {
  return addRandomTile(addRandomTile(createEmptyGrid()));
}

function slideRowLeft(row: number[]): { row: number[]; gained: number; merged: boolean } {
  const nonZero = row.filter((v) => v !== 0);
  const res: number[] = [];
  let gained = 0;
  let merged = false;
  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      res.push(val);
      gained += val;
      merged = true;
      i++;
    } else {
      res.push(nonZero[i]);
    }
  }
  while (res.length < 4) res.push(0);
  return { row: res, gained, merged };
}

function rotateClockwise(grid: Grid): Grid {
  const next = createEmptyGrid();
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      next[c][3 - r] = grid[r][c];
    }
  }
  return next;
}

function moveGrid(grid: Grid, dir: Dir): { next: Grid; moved: boolean; gained: number; merged: boolean } {
  const rotations: Record<Dir, number> = { left: 0, down: 1, right: 2, up: 3 };
  let work = grid.map((r) => [...r]);
  for (let i = 0; i < rotations[dir]; i++) work = rotateClockwise(work);

  let gained = 0;
  let mergedAny = false;
  const slid = work.map((row) => {
    const out = slideRowLeft(row);
    gained += out.gained;
    if (out.merged) mergedAny = true;
    return out.row;
  });

  work = slid;
  for (let i = 0; i < (4 - rotations[dir]) % 4; i++) work = rotateClockwise(work);

  let moved = false;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (work[r][c] !== grid[r][c]) moved = true;
    }
  }

  return { next: moved ? addRandomTile(work) : grid, moved, gained, merged: mergedAny };
}

function canMove(grid: Grid): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) return true;
      if (r < 3 && grid[r][c] === grid[r + 1][c]) return true;
      if (c < 3 && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
}

const TILE_STYLES: Record<number, string> = {
  0: 'bg-slate-900/70 text-transparent',
  2: 'bg-slate-800 text-slate-100',
  4: 'bg-slate-700 text-slate-100',
  8: 'bg-amber-600/90 text-white',
  16: 'bg-orange-600/90 text-white',
  32: 'bg-rose-600/90 text-white',
  64: 'bg-red-600 text-white',
  128: 'bg-amber-500 text-slate-950',
  256: 'bg-yellow-400 text-slate-950',
  512: 'bg-emerald-400 text-slate-950',
  1024: 'bg-cyan-400 text-slate-950',
  2048: 'bg-violet-400 text-slate-950',
};

export const Game2048: React.FC = () => {
  const [grid, setGrid] = useState<Grid>(() => init2048());
  const [score, setScore] = useState(0);
  const [best, setBest] = useState<number>(() => {
    const s = typeof window !== 'undefined' ? localStorage.getItem('myraa_2048_best') : null;
    return s ? parseInt(s, 10) : 0;
  });
  const [hasWon, setHasWon] = useState(false);

  const isGameOver = !canMove(grid);

  const performMove = useCallback(
    (dir: Dir) => {
      if (isGameOver) return;
      const res = moveGrid(grid, dir);
      if (!res.moved) return;

      setGrid(res.next);
      const nextScore = score + res.gained;
      setScore(nextScore);
      if (nextScore > best) {
        setBest(nextScore);
        localStorage.setItem('myraa_2048_best', String(nextScore));
      }

      if (!hasWon && res.next.some((row) => row.some((v) => v >= 2048))) {
        setHasWon(true);
        gameAudio.playWin();
      } else if (res.merged) {
        gameAudio.playMerge();
      } else {
        gameAudio.playClick();
      }
    },
    [grid, score, best, hasWon, isGameOver]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const map: Record<string, Dir> = {
        ArrowUp: 'up',
        ArrowDown: 'down',
        ArrowLeft: 'left',
        ArrowRight: 'right',
        w: 'up',
        s: 'down',
        a: 'left',
        d: 'right',
      };
      const dir = map[e.key];
      if (dir) {
        e.preventDefault();
        performMove(dir);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [performMove]);

  const resetGame = () => {
    setGrid(init2048());
    setScore(0);
    setHasWon(false);
    gameAudio.playClick();
  };

  return (
    <div className="flex flex-col items-center gap-3.5 w-full max-w-sm mx-auto">
      <div className="w-full flex items-center justify-between text-xs font-mono tabular-nums px-1">
        <span>
          Score: <strong className="text-cyan-300 text-sm">{score}</strong>
        </span>
        <span>
          Best: <strong className="text-amber-300 text-sm">{best}</strong>
        </span>
      </div>

      <div className="relative p-3 rounded-2xl bg-slate-950 border border-slate-800 shadow-2xl">
        <div className="grid grid-cols-4 gap-2">
          {grid.map((row, r) =>
            row.map((val, c) => (
              <div
                key={`${r}-${c}`}
                className={`w-16 h-16 sm:w-18 sm:h-18 rounded-xl flex items-center justify-center font-bold font-mono tabular-nums transition-all duration-100 ${
                  TILE_STYLES[val] || 'bg-fuchsia-500 text-white'
                } ${val >= 1000 ? 'text-base' : val >= 100 ? 'text-lg' : 'text-xl'}`}
              >
                {val || ''}
              </div>
            ))
          )}
        </div>

        {isGameOver && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center gap-2 p-4">
            <Trophy className="w-7 h-7 text-amber-400" />
            <p className="text-sm font-bold text-slate-100">No Moves Left!</p>
            <p className="text-xs text-slate-400 font-mono">Final Score: {score}</p>
            <button
              type="button"
              onClick={resetGame}
              className="mt-1 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer"
            >
              Play Again
            </button>
          </div>
        )}
      </div>

      {/* On-screen D-Pad + Restart */}
      <div className="flex items-center gap-4">
        <div className="grid grid-cols-3 gap-1 w-28">
          <div />
          <button
            type="button"
            onClick={() => performMove('up')}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 flex justify-center cursor-pointer"
            aria-label="Slide up"
          >
            <ArrowUp className="w-4 h-4 text-slate-200" />
          </button>
          <div />
          <button
            type="button"
            onClick={() => performMove('left')}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 flex justify-center cursor-pointer"
            aria-label="Slide left"
          >
            <ArrowLeft className="w-4 h-4 text-slate-200" />
          </button>
          <button
            type="button"
            onClick={() => performMove('down')}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 flex justify-center cursor-pointer"
            aria-label="Slide down"
          >
            <ArrowDown className="w-4 h-4 text-slate-200" />
          </button>
          <button
            type="button"
            onClick={() => performMove('right')}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 flex justify-center cursor-pointer"
            aria-label="Slide right"
          >
            <ArrowRight className="w-4 h-4 text-slate-200" />
          </button>
        </div>

        <button
          type="button"
          onClick={resetGame}
          className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>New Grid</span>
        </button>
      </div>
    </div>
  );
};
