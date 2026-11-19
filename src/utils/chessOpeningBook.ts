/**
 * Standard Chess Opening Book (ECO-indexed SAN move tree)
 * Allows Myraa to play established, strong opening theory without calculating from scratch.
 */

import type { ChessDifficulty, ChessMove } from './chessEngine.ts';

export interface OpeningLine {
  eco: string;
  name: string;
  weight: number;
  moves: string[];
}

export interface OpeningBookHit {
  move: ChessMove;
  eco: string;
  name: string;
}

const stripAnnotations = (san: string): string => san.replace(/[+#!?]/g, '');

export const OPENING_BOOK: OpeningLine[] = [
  // ============================================================================
  // 1. e4 — King's Pawn Openings
  // ============================================================================
  {
    eco: 'C65',
    name: 'Ruy Lopez (Berlin Defense)',
    weight: 9,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6'],
  },
  {
    eco: 'C88',
    name: 'Ruy Lopez (Closed Mainline)',
    weight: 10,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6'],
  },
  {
    eco: 'C78',
    name: 'Ruy Lopez (Morphy Defense)',
    weight: 8,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'b5', 'Bb3', 'Bc5'],
  },
  {
    eco: 'C64',
    name: 'Ruy Lopez (Classical)',
    weight: 5,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Bc5', 'c3', 'Nf6', 'O-O', 'O-O'],
  },
  {
    eco: 'C54',
    name: 'Italian Game (Giuoco Piano)',
    weight: 10,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'O-O'],
  },
  {
    eco: 'C53',
    name: 'Italian Game (Center Attack)',
    weight: 7,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+'],
  },
  {
    eco: 'C55',
    name: 'Italian Game (Two Knights Defense)',
    weight: 9,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Bc5', 'O-O', 'd6', 'c3', 'O-O'],
  },
  {
    eco: 'C58',
    name: 'Italian Game (Polerio Defense)',
    weight: 6,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5', 'Bb5+', 'c6'],
  },
  {
    eco: 'C45',
    name: 'Scotch Game',
    weight: 8,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5', 'Be3', 'Qf6', 'c3', 'Nge7'],
  },
  {
    eco: 'C45',
    name: 'Scotch Game (Schmidt Variation)',
    weight: 7,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5', 'Qe7'],
  },
  {
    eco: 'C42',
    name: "Petrov's Defense",
    weight: 6,
    moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5', 'Bd3', 'Nc6'],
  },

  // Sicilian Defense
  {
    eco: 'B90',
    name: 'Sicilian Defense (Najdorf)',
    weight: 10,
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nb3', 'Be6'],
  },
  {
    eco: 'B92',
    name: 'Sicilian Najdorf (6.Be2)',
    weight: 8,
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be2', 'e5', 'Nb3', 'Be7'],
  },
  {
    eco: 'B76',
    name: 'Sicilian Dragon (Yugoslav Attack)',
    weight: 7,
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O'],
  },
  {
    eco: 'B33',
    name: 'Sicilian Sveshnikov',
    weight: 8,
    moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6'],
  },
  {
    eco: 'B44',
    name: 'Sicilian Taimanov',
    weight: 7,
    moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6', 'Nc3', 'Qc7', 'Be2', 'a6'],
  },
  {
    eco: 'B22',
    name: 'Sicilian Alapin',
    weight: 6,
    moves: ['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4', 'Nf3', 'Nc6'],
  },

  // French & Caro-Kann & Scandinavian
  {
    eco: 'C18',
    name: 'French Defense (Winawer)',
    weight: 8,
    moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3', 'Ne7'],
  },
  {
    eco: 'C11',
    name: 'French Defense (Classical)',
    weight: 7,
    moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e5', 'Nfd7', 'Bxe7', 'Qxe7'],
  },
  {
    eco: 'C02',
    name: 'French Defense (Advance)',
    weight: 6,
    moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'],
  },
  {
    eco: 'B18',
    name: 'Caro-Kann Defense (Classical)',
    weight: 9,
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6'],
  },
  {
    eco: 'B12',
    name: 'Caro-Kann Defense (Advance)',
    weight: 8,
    moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'Be2', 'c5'],
  },
  {
    eco: 'B01',
    name: 'Scandinavian Defense',
    weight: 5,
    moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'Bf5'],
  },
  {
    eco: 'B07',
    name: 'Pirc Defense',
    weight: 5,
    moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3', 'Bg7', 'Be2', 'O-O'],
  },

  // ============================================================================
  // 1. d4 — Queen's Pawn Openings
  // ============================================================================
  {
    eco: 'D37',
    name: "Queen's Gambit Declined (Classical)",
    weight: 10,
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6'],
  },
  {
    eco: 'D35',
    name: "Queen's Gambit Declined (Exchange)",
    weight: 8,
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5', 'Bg5', 'Be7', 'e3', 'c6'],
  },
  {
    eco: 'D27',
    name: "Queen's Gambit Accepted",
    weight: 7,
    moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4', 'c5', 'O-O', 'a6'],
  },
  {
    eco: 'D15',
    name: 'Slav Defense',
    weight: 9,
    moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5', 'e3', 'e6'],
  },
  {
    eco: 'D45',
    name: 'Semi-Slav Defense',
    weight: 8,
    moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'e3', 'Nbd7', 'Bd3', 'dxc4'],
  },
  {
    eco: 'D02',
    name: 'London System',
    weight: 8,
    moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6', 'Nd2', 'e6', 'Ngf3', 'Bd6'],
  },
  {
    eco: 'E97',
    name: "King's Indian Defense (Mar del Plata)",
    weight: 9,
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6'],
  },
  {
    eco: 'E32',
    name: 'Nimzo-Indian Defense',
    weight: 10,
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5'],
  },
  {
    eco: 'E15',
    name: "Queen's Indian Defense",
    weight: 7,
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Ba6', 'b3', 'Bb4+', 'Bd2', 'Be7'],
  },
  {
    eco: 'D85',
    name: 'Grünfeld Defense (Exchange)',
    weight: 8,
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7'],
  },
  {
    eco: 'E04',
    name: 'Catalan Opening',
    weight: 9,
    moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'dxc4', 'Nf3', 'Be7', 'O-O', 'O-O'],
  },

  // ============================================================================
  // Flank Openings (English, Réti)
  // ============================================================================
  {
    eco: 'A29',
    name: 'English Opening (Four Knights)',
    weight: 8,
    moves: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'd5', 'cxd5', 'Nxd5'],
  },
  {
    eco: 'A34',
    name: 'English Opening (Symmetrical)',
    weight: 7,
    moves: ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'Nf3', 'Nf6'],
  },
  {
    eco: 'A09',
    name: 'Réti Opening',
    weight: 7,
    moves: ['Nf3', 'd5', 'c4', 'd4', 'b4', 'f6', 'e3', 'e5'],
  },
];

const FIRST_MOVE_LABELS: Record<string, { eco: string; name: string }> = {
  e4: { eco: 'B00', name: "King's Pawn Opening" },
  d4: { eco: 'A40', name: "Queen's Pawn Opening" },
  c4: { eco: 'A10', name: 'English Opening' },
  Nf3: { eco: 'A04', name: 'Réti / Zukertort Opening' },
};

/**
 * Checks whether a candidate SAN move is present in the opening book after `historySans`.
 */
export function isKnownBookMove(historySans: string[], candidateSan: string): boolean {
  const normHistory = historySans.map(stripAnnotations);
  const normCandidate = stripAnnotations(candidateSan);
  const ply = normHistory.length;

  return OPENING_BOOK.some((line) => {
    if (line.moves.length <= ply) return false;
    for (let i = 0; i < ply; i++) {
      if (stripAnnotations(line.moves[i]) !== normHistory[i]) return false;
    }
    return stripAnnotations(line.moves[ply]) === normCandidate;
  });
}

export const OPENING_BOOK_MAX_PLY: Record<
  'beginner' | 'intermediate' | 'advanced' | 'expert',
  number
> = {
  beginner: 4, // Up to 2 full moves: varied sidelines, exits theory early
  intermediate: 8, // Up to 4 full moves: solid mainlines into middlegame
  advanced: 14, // Up to 7 full moves: strong tournament preparation
  expert: 18, // Full opening book depth: deep mainline preparation
};

function normalizeTier(
  difficulty: ChessDifficulty
): 'beginner' | 'intermediate' | 'advanced' | 'expert' {
  if (difficulty === 'beginner' || difficulty === 'easy' || difficulty === 'casual') {
    return 'beginner';
  }
  if (difficulty === 'expert' || difficulty === 'master') {
    return 'expert';
  }
  if (difficulty === 'advanced' || difficulty === 'hard') {
    return 'advanced';
  }
  return 'intermediate';
}

/**
 * Looks up a strong weighted book move for Myraa given the current SAN move history.
 * Book depth and mainline weighting scale with difficulty (Beginner / Intermediate / Advanced / Expert).
 */
export function lookupOpeningBookMove(
  historySans: string[],
  legalMoves: ChessMove[],
  difficulty: ChessDifficulty = 'intermediate'
): OpeningBookHit | null {
  if (legalMoves.length === 0) return null;

  const tier = normalizeTier(difficulty);
  const normHistory = historySans.map(stripAnnotations);
  const ply = normHistory.length;

  // Enforce difficulty-specific opening book depth limit
  if (ply >= OPENING_BOOK_MAX_PLY[tier]) return null;

  // Aggregate weights per distinct candidate legal move
  const candidates = new Map<
    string,
    { move: ChessMove; weight: number; eco: string; name: string }
  >();

  for (const line of OPENING_BOOK) {
    if (line.moves.length <= ply) continue;
    let prefixMatch = true;
    for (let i = 0; i < ply; i++) {
      if (stripAnnotations(line.moves[i]) !== normHistory[i]) {
        prefixMatch = false;
        break;
      }
    }
    if (!prefixMatch) continue;

    const bookSan = stripAnnotations(line.moves[ply]);
    const legal = legalMoves.find((m) => stripAnnotations(m.san) === bookSan);
    if (!legal) continue;

    const existing = candidates.get(legal.san);
    const weightBoost =
      tier === 'expert'
        ? line.weight * line.weight * line.weight
        : tier === 'advanced'
        ? line.weight * line.weight
        : tier === 'beginner'
        ? Math.sqrt(line.weight)
        : line.weight;
    if (existing) {
      existing.weight += weightBoost;
    } else {
      candidates.set(legal.san, {
        move: legal,
        weight: weightBoost,
        eco: line.eco,
        name: line.name,
      });
    }
  }

  if (candidates.size === 0) return null;

  const entries = Array.from(candidates.values());
  const totalWeight = entries.reduce((acc, e) => acc + e.weight, 0);
  let roll = Math.random() * totalWeight;

  for (const entry of entries) {
    roll -= entry.weight;
    if (roll <= 0) {
      return {
        move: entry.move,
        eco: entry.eco,
        name: entry.name,
      };
    }
  }

  const fallback = entries[0];
  return { move: fallback.move, eco: fallback.eco, name: fallback.name };
}

/**
 * Identifies the current chess opening (ECO + Name) from the played move history.
 */
export function detectOpeningName(
  historySans: string[]
): { eco: string; name: string } | null {
  if (historySans.length === 0) return null;

  const normHistory = historySans.map(stripAnnotations);
  let bestLine: OpeningLine | null = null;
  let bestMatchLen = 0;

  for (const line of OPENING_BOOK) {
    let matched = 0;
    const limit = Math.min(normHistory.length, line.moves.length);
    for (let i = 0; i < limit; i++) {
      if (stripAnnotations(line.moves[i]) === normHistory[i]) {
        matched++;
      } else {
        break;
      }
    }
    if (matched >= 2 && matched > bestMatchLen) {
      bestMatchLen = matched;
      bestLine = line;
    }
  }

  if (bestLine) {
    return { eco: bestLine.eco, name: bestLine.name };
  }

  const first = normHistory[0];
  return FIRST_MOVE_LABELS[first] || null;
}
