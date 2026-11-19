import React, { useState, useEffect, useCallback } from 'react';
import { Lightbulb, RotateCcw, Delete } from 'lucide-react';
import { gameAudio } from '../../utils/gameAudio.ts';

const WORD_BANK: Array<{ word: string; clue: string }> = [
  { word: 'VOICE', clue: 'How you talk to Myraa hands-free' },
  { word: 'AUDIO', clue: 'Sound waves streaming at 16kHz' },
  { word: 'CHESS', clue: 'The classic 64-square strategy game' },
  { word: 'BRAIN', clue: 'Center of memory and intelligence' },
  { word: 'SPARK', clue: 'Bright flash of creative energy' },
  { word: 'ORBIT', clue: 'Curved path around a planet or core' },
  { word: 'PULSE', clue: 'Rhythmic acoustic beat' },
  { word: 'FLAME', clue: 'Warm glowing light' },
  { word: 'SWIFT', clue: 'Fast and effortless movement' },
  { word: 'LUCID', clue: 'Crystal clear and expressive' },
  { word: 'CROWN', clue: 'Worn by the Chess King and Queen' },
  { word: 'KNIGHT', clue: 'Actually wait - 5 letters! Try ROOKS or QUEEN' },
].filter((w) => w.word.length === 5);

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

type TileMark = 'correct' | 'present' | 'absent';

function evaluateGuess(guess: string, target: string): TileMark[] {
  const result: TileMark[] = Array(5).fill('absent');
  const remaining: Record<string, number> = {};

  for (let i = 0; i < 5; i++) {
    if (guess[i] === target[i]) {
      result[i] = 'correct';
    } else {
      remaining[target[i]] = (remaining[target[i]] || 0) + 1;
    }
  }

  for (let i = 0; i < 5; i++) {
    if (result[i] === 'correct') continue;
    const ch = guess[i];
    if (remaining[ch] && remaining[ch] > 0) {
      result[i] = 'present';
      remaining[ch]--;
    }
  }
  return result;
}

export const WordGuessGame: React.FC<{ companionName: string }> = ({ companionName }) => {
  const [puzzleIdx, setPuzzleIdx] = useState(() => Math.floor(Math.random() * WORD_BANK.length));
  const [guesses, setGuesses] = useState<string[]>([]);
  const [currentGuess, setCurrentGuess] = useState('');
  const [showClue, setShowClue] = useState(false);

  const puzzle = WORD_BANK[puzzleIdx];
  const target = puzzle.word;
  const hasWon = guesses.includes(target);
  const isLost = !hasWon && guesses.length >= 6;
  const isOver = hasWon || isLost;

  const submitGuess = useCallback(() => {
    if (isOver || currentGuess.length !== 5) return;
    const nextGuesses = [...guesses, currentGuess];
    setGuesses(nextGuesses);
    setCurrentGuess('');

    if (currentGuess === target) {
      gameAudio.playWin();
    } else if (nextGuesses.length >= 6) {
      gameAudio.playLose();
    } else {
      gameAudio.playMove();
    }
  }, [isOver, currentGuess, guesses, target]);

  const handleKeyInput = useCallback(
    (key: string) => {
      if (isOver) return;
      if (key === 'ENTER') {
        submitGuess();
      } else if (key === 'BACK') {
        setCurrentGuess((prev) => prev.slice(0, -1));
      } else if (/^[A-Z]$/.test(key) && currentGuess.length < 5) {
        gameAudio.playClick();
        setCurrentGuess((prev) => prev + key);
      }
    },
    [isOver, currentGuess.length, submitGuess]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Enter') handleKeyInput('ENTER');
      else if (e.key === 'Backspace') handleKeyInput('BACK');
      else if (/^[a-zA-Z]$/.test(e.key)) handleKeyInput(e.key.toUpperCase());
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKeyInput]);

  const keyStatus: Record<string, TileMark> = {};
  guesses.forEach((g) => {
    const marks = evaluateGuess(g, target);
    for (let i = 0; i < 5; i++) {
      const ch = g[i];
      const m = marks[i];
      if (m === 'correct') keyStatus[ch] = 'correct';
      else if (m === 'present' && keyStatus[ch] !== 'correct') keyStatus[ch] = 'present';
      else if (!keyStatus[ch]) keyStatus[ch] = 'absent';
    }
  });

  const startNewWord = () => {
    setPuzzleIdx((prev) => (prev + 1 + Math.floor(Math.random() * (WORD_BANK.length - 1))) % WORD_BANK.length);
    setGuesses([]);
    setCurrentGuess('');
    setShowClue(false);
    gameAudio.playClick();
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-md mx-auto">
      <div className="w-full flex items-center justify-between text-xs px-1">
        <span className="text-slate-300 font-medium">
          {hasWon
            ? `Solved in ${guesses.length}/6 tries!`
            : isLost
            ? `Word was ${target}`
            : 'Guess the 5-letter word'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowClue(!showClue)}
            className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-amber-300 text-[11px] flex items-center gap-1 cursor-pointer"
          >
            <Lightbulb className="w-3 h-3" />
            <span>{companionName} Clue</span>
          </button>
          <button
            type="button"
            onClick={startNewWord}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>New Word</span>
          </button>
        </div>
      </div>

      {showClue && (
        <p className="text-xs text-amber-200/90 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-1.5 w-full text-center">
          {companionName}&apos;s Clue: {puzzle.clue}
        </p>
      )}

      {/* 6x5 Word Grid */}
      <div className="grid grid-rows-6 gap-1.5 p-2.5 rounded-2xl bg-slate-950 border border-slate-800">
        {Array.from({ length: 6 }).map((_, rowIdx) => {
          const isSubmitted = rowIdx < guesses.length;
          const isCurrent = rowIdx === guesses.length;
          const word = isSubmitted ? guesses[rowIdx] : isCurrent ? currentGuess : '';
          const marks = isSubmitted ? evaluateGuess(word, target) : null;

          return (
            <div key={rowIdx} className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 5 }).map((__, colIdx) => {
                const letter = word[colIdx] || '';
                const mark = marks ? marks[colIdx] : null;
                const tileClass =
                  mark === 'correct'
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : mark === 'present'
                    ? 'bg-amber-600 border-amber-500 text-white'
                    : mark === 'absent'
                    ? 'bg-slate-800 border-slate-700 text-slate-400'
                    : letter
                    ? 'bg-slate-900 border-slate-600 text-slate-100'
                    : 'bg-slate-900/50 border-slate-800 text-slate-100';

                return (
                  <div
                    key={colIdx}
                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-lg border flex items-center justify-center font-bold text-lg font-mono transition-colors ${tileClass}`}
                  >
                    {letter}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* On-Screen Keyboard */}
      <div className="w-full space-y-1">
        {KEYBOARD_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="flex justify-center gap-1">
            {row.map((key) => {
              const status = keyStatus[key];
              const bg =
                status === 'correct'
                  ? 'bg-emerald-600 text-white'
                  : status === 'present'
                  ? 'bg-amber-600 text-white'
                  : status === 'absent'
                  ? 'bg-slate-900 text-slate-500'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-100';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleKeyInput(key)}
                  className={`h-9 rounded-md font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center ${
                    key === 'ENTER' || key === 'BACK' ? 'px-2.5 text-[10px]' : 'w-8 sm:w-9'
                  } ${bg}`}
                >
                  {key === 'BACK' ? <Delete className="w-3.5 h-3.5" /> : key}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};
