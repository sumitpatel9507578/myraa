import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Play, Pause, RotateCcw } from 'lucide-react';
import { gameAudio } from '../../utils/gameAudio.ts';

const GRID_SIZE = 18;
type Point = { x: number; y: number };
type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

function randomFood(snake: Point[]): Point {
  while (true) {
    const pt = {
      x: Math.floor(Math.random() * GRID_SIZE),
      y: Math.floor(Math.random() * GRID_SIZE),
    };
    if (!snake.some((s) => s.x === pt.x && s.y === pt.y)) return pt;
  }
}

export const SnakeGame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState<number>(() => {
    const s = typeof window !== 'undefined' ? localStorage.getItem('myraa_snake_best') : null;
    return s ? parseInt(s, 10) : 0;
  });
  const [status, setStatus] = useState<'READY' | 'PLAYING' | 'PAUSED' | 'GAME_OVER'>('READY');

  const snakeRef = useRef<Point[]>([
    { x: 9, y: 9 },
    { x: 8, y: 9 },
    { x: 7, y: 9 },
  ]);
  const dirRef = useRef<Direction>('RIGHT');
  const nextDirRef = useRef<Direction>('RIGHT');
  const foodRef = useRef<Point>({ x: 14, y: 9 });
  const scoreRef = useRef(0);

  const setDirection = useCallback((next: Direction) => {
    const cur = dirRef.current;
    if (
      (next === 'UP' && cur === 'DOWN') ||
      (next === 'DOWN' && cur === 'UP') ||
      (next === 'LEFT' && cur === 'RIGHT') ||
      (next === 'RIGHT' && cur === 'LEFT')
    ) {
      return;
    }
    nextDirRef.current = next;
  }, []);

  const resetAndStart = useCallback(() => {
    const initial: Point[] = [
      { x: 9, y: 9 },
      { x: 8, y: 9 },
      { x: 7, y: 9 },
    ];
    snakeRef.current = initial;
    dirRef.current = 'RIGHT';
    nextDirRef.current = 'RIGHT';
    foodRef.current = randomFood(initial);
    scoreRef.current = 0;
    setScore(0);
    setStatus('PLAYING');
    gameAudio.playClick();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const map: Record<string, Direction> = {
        ArrowUp: 'UP',
        ArrowDown: 'DOWN',
        ArrowLeft: 'LEFT',
        ArrowRight: 'RIGHT',
        w: 'UP',
        s: 'DOWN',
        a: 'LEFT',
        d: 'RIGHT',
      };
      if (map[e.key]) {
        e.preventDefault();
        setDirection(map[e.key]);
        if (status === 'READY') setStatus('PLAYING');
      } else if (e.key === ' ') {
        e.preventDefault();
        setStatus((prev) =>
          prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' || prev === 'READY' ? 'PLAYING' : prev
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setDirection, status]);

  // Draw board helper
  const drawBoard = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const cell = size / GRID_SIZE;

    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, size, size);

    // Subtle coordinate grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell);
      ctx.lineTo(size, i * cell);
      ctx.stroke();
    }

    // Food orb
    const food = foodRef.current;
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(food.x * cell + cell / 2, food.y * cell + cell / 2, cell * 0.36, 0, Math.PI * 2);
    ctx.fill();

    // Snake body
    snakeRef.current.forEach((seg, idx) => {
      ctx.fillStyle = idx === 0 ? '#10b981' : idx % 2 === 0 ? '#06b6d4' : '#0891b2';
      const pad = idx === 0 ? 1.5 : 2.2;
      ctx.beginPath();
      ctx.roundRect(seg.x * cell + pad, seg.y * cell + pad, cell - pad * 2, cell - pad * 2, 4);
      ctx.fill();
    });
  }, []);

  useEffect(() => {
    drawBoard();
  }, [drawBoard, status, score]);

  useEffect(() => {
    if (status !== 'PLAYING') return;

    const speedMs = Math.max(75, 145 - Math.floor(scoreRef.current / 3) * 6);
    const timer = setInterval(() => {
      dirRef.current = nextDirRef.current;
      const head = snakeRef.current[0];
      const nextHead: Point = {
        x: head.x + (dirRef.current === 'RIGHT' ? 1 : dirRef.current === 'LEFT' ? -1 : 0),
        y: head.y + (dirRef.current === 'DOWN' ? 1 : dirRef.current === 'UP' ? -1 : 0),
      };

      const hitWall =
        nextHead.x < 0 || nextHead.x >= GRID_SIZE || nextHead.y < 0 || nextHead.y >= GRID_SIZE;
      const hitSelf = snakeRef.current.some((s) => s.x === nextHead.x && s.y === nextHead.y);

      if (hitWall || hitSelf) {
        gameAudio.playLose();
        setStatus('GAME_OVER');
        return;
      }

      const nextSnake = [nextHead, ...snakeRef.current];
      if (nextHead.x === foodRef.current.x && nextHead.y === foodRef.current.y) {
        scoreRef.current += 1;
        setScore(scoreRef.current);
        if (scoreRef.current > highScore) {
          setHighScore(scoreRef.current);
          localStorage.setItem('myraa_snake_best', String(scoreRef.current));
        }
        foodRef.current = randomFood(nextSnake);
        gameAudio.playMerge();
      } else {
        nextSnake.pop();
      }

      snakeRef.current = nextSnake;
      drawBoard();
    }, speedMs);

    return () => clearInterval(timer);
  }, [status, drawBoard, highScore]);

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-sm mx-auto">
      <div className="w-full flex items-center justify-between text-xs font-mono tabular-nums px-1">
        <span>
          Score: <strong className="text-emerald-400 text-sm">{score}</strong>
        </span>
        <span>
          Best: <strong className="text-amber-300 text-sm">{highScore}</strong>
        </span>
      </div>

      <div className="relative rounded-2xl overflow-hidden border border-slate-800 shadow-2xl bg-[#090d16]">
        <canvas ref={canvasRef} width={324} height={324} className="block" />

        {status !== 'PLAYING' && (
          <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <h4 className="text-sm font-bold text-slate-100">
              {status === 'GAME_OVER'
                ? 'Game Over!'
                : status === 'PAUSED'
                ? 'Paused'
                : 'Neon Snake Arcade'}
            </h4>
            <p className="text-xs text-slate-400">
              {status === 'GAME_OVER'
                ? `Final score: ${score}`
                : 'Use Arrow Keys / WASD or the D-Pad below'}
            </p>
            <button
              type="button"
              onClick={status === 'PAUSED' ? () => setStatus('PLAYING') : resetAndStart}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{status === 'PAUSED' ? 'Resume' : status === 'GAME_OVER' ? 'Play Again' : 'Start Game'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-4">
        <div className="grid grid-cols-3 gap-1 w-28">
          <div />
          <button
            type="button"
            onClick={() => setDirection('UP')}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 flex justify-center cursor-pointer"
          >
            <ArrowUp className="w-4 h-4 text-slate-200" />
          </button>
          <div />
          <button
            type="button"
            onClick={() => setDirection('LEFT')}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 flex justify-center cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-slate-200" />
          </button>
          <button
            type="button"
            onClick={() => setDirection('DOWN')}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 flex justify-center cursor-pointer"
          >
            <ArrowDown className="w-4 h-4 text-slate-200" />
          </button>
          <button
            type="button"
            onClick={() => setDirection('RIGHT')}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 flex justify-center cursor-pointer"
          >
            <ArrowRight className="w-4 h-4 text-slate-200" />
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() =>
              setStatus((s) => (s === 'PLAYING' ? 'PAUSED' : s === 'PAUSED' ? 'PLAYING' : s))
            }
            disabled={status === 'READY' || status === 'GAME_OVER'}
            className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
          >
            {status === 'PLAYING' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{status === 'PLAYING' ? 'Pause' : 'Resume'}</span>
          </button>
          <button
            type="button"
            onClick={resetAndStart}
            className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>
        </div>
      </div>
    </div>
  );
};
