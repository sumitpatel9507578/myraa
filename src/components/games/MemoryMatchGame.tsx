import React, { useState, useEffect } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { gameAudio } from '../../utils/gameAudio.ts';

interface CardItem {
  id: number;
  symbol: string;
  matched: boolean;
}

const SYMBOLS = ['🦊', '🚀', '🎧', '⚡', '🌙', '💎', '🔥', '🎯'];

function buildDeck(): CardItem[] {
  const doubled = [...SYMBOLS, ...SYMBOLS];
  for (let i = doubled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [doubled[i], doubled[j]] = [doubled[j], doubled[i]];
  }
  return doubled.map((symbol, idx) => ({ id: idx, symbol, matched: false }));
}

export const MemoryMatchGame: React.FC = () => {
  const [cards, setCards] = useState<CardItem[]>(() => buildDeck());
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [bestMoves, setBestMoves] = useState<number | null>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('myraa_memory_best') : null;
    return saved ? parseInt(saved, 10) : null;
  });
  const [locked, setLocked] = useState(false);

  const matchedPairs = cards.filter((c) => c.matched).length / 2;
  const isComplete = matchedPairs === SYMBOLS.length;

  useEffect(() => {
    if (flippedIndices.length !== 2) return;
    const [first, second] = flippedIndices;
    setLocked(true);
    setMoves((m) => m + 1);

    if (cards[first].symbol === cards[second].symbol) {
      const updated = cards.map((c, idx) =>
        idx === first || idx === second ? { ...c, matched: true } : c
      );
      setCards(updated);
      setFlippedIndices([]);
      setLocked(false);

      const allDone = updated.every((c) => c.matched);
      if (allDone) {
        gameAudio.playWin();
        const finalMoves = moves + 1;
        if (bestMoves === null || finalMoves < bestMoves) {
          setBestMoves(finalMoves);
          localStorage.setItem('myraa_memory_best', String(finalMoves));
        }
      } else {
        gameAudio.playMerge();
      }
    } else {
      const timer = setTimeout(() => {
        setFlippedIndices([]);
        setLocked(false);
      }, 650);
      return () => clearTimeout(timer);
    }
  }, [flippedIndices]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCardClick = (idx: number) => {
    if (locked || cards[idx].matched || flippedIndices.includes(idx)) return;
    gameAudio.playClick();
    setFlippedIndices((prev) => [...prev, idx]);
  };

  const resetDeck = () => {
    setCards(buildDeck());
    setFlippedIndices([]);
    setMoves(0);
    setLocked(false);
    gameAudio.playClick();
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-md mx-auto">
      <div className="w-full flex items-center justify-between text-xs font-mono tabular-nums px-1">
        <span className="text-slate-300">
          Pairs: <strong className="text-emerald-400">{matchedPairs}/{SYMBOLS.length}</strong>
        </span>
        <span className="text-slate-300">
          Moves: <strong className="text-cyan-300">{moves}</strong>
        </span>
        <span className="text-slate-400">
          Best: <strong className="text-amber-300">{bestMoves ?? '—'}</strong>
        </span>
      </div>

      <div className="grid grid-cols-4 gap-2.5 p-3 rounded-2xl bg-slate-950 border border-slate-800 shadow-xl">
        {cards.map((card, idx) => {
          const isOpen = card.matched || flippedIndices.includes(idx);
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleCardClick(idx)}
              className={`w-16 h-16 sm:w-20 sm:h-20 rounded-xl border text-2xl sm:text-3xl flex items-center justify-center transition-all duration-150 cursor-pointer ${
                card.matched
                  ? 'bg-emerald-500/15 border-emerald-500/40 scale-95'
                  : isOpen
                  ? 'bg-slate-800 border-cyan-400/60'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80'
              }`}
              aria-label={isOpen ? card.symbol : 'Hidden memory card'}
            >
              {isOpen ? card.symbol : <span className="text-xs font-mono text-slate-600">?</span>}
            </button>
          );
        })}
      </div>

      {isComplete && (
        <div className="text-xs text-emerald-300 font-medium flex items-center gap-1.5">
          <Trophy className="w-4 h-4 text-amber-400" />
          <span>Cleared in {moves} moves!</span>
        </div>
      )}

      <button
        type="button"
        onClick={resetDeck}
        className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
      >
        <RotateCcw className="w-4 h-4" />
        <span>{isComplete ? 'Play Again' : 'Shuffle New Deck'}</span>
      </button>
    </div>
  );
};
