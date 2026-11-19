/**
 * Self-contained TypeScript Chess Engine
 * Full rules: legal moves, check/checkmate/stalemate, castling, en passant, promotion,
 * SAN algebraic notation parser, material evaluation, and Negamax + Alpha-Beta AI.
 */

import { isKnownBookMove, lookupOpeningBookMove } from './chessOpeningBook.ts';

export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type CanonicalChessDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert';
export type ChessDifficulty =
  | CanonicalChessDifficulty
  | 'easy'
  | 'medium'
  | 'hard'
  | 'casual'
  | 'balanced'
  | 'master';

export function normalizeDifficulty(
  difficulty: ChessDifficulty
): CanonicalChessDifficulty {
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

export interface ChessPiece {
  color: PieceColor;
  type: PieceType;
}

export interface SquareCoord {
  r: number; // 0 = rank 8 (top), 7 = rank 1 (bottom)
  c: number; // 0 = file a (left), 7 = file h (right)
}

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export type MoveQuality =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface MoveEvaluation {
  quality: MoveQuality;
  symbol: string;
  label: string;
  cpLoss: number;
  bestSan: string;
  bestSpoken?: string;
  bestFrom?: SquareCoord;
  bestTo?: SquareCoord;
  playedSan: string;
  summary: string;
  blunderOrOpportunity: string;
  tacticalAdvice: string;
}

export interface ChessMove {
  from: SquareCoord;
  to: SquareCoord;
  piece: PieceType;
  color: PieceColor;
  captured?: PieceType;
  promotion?: PieceType;
  isCastleKing?: boolean;
  isCastleQueen?: boolean;
  isEnPassant?: boolean;
  san: string;
  quality?: MoveQuality;
  qualitySymbol?: string;
  bestSan?: string;
  bestFrom?: SquareCoord;
  bestTo?: SquareCoord;
  isBook?: boolean;
  openingName?: string;
  eco?: string;
}

export interface ChessState {
  board: (ChessPiece | null)[][];
  turn: PieceColor;
  castling: CastlingRights;
  enPassant: SquareCoord | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  history: ChessMove[];
  capturedByWhite: PieceType[];
  capturedByBlack: PieceType[];
}

export type ChessGameStatus = 'playing' | 'check' | 'checkmate' | 'stalemate' | 'draw';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export function coordToAlgebraic(sq: SquareCoord): string {
  return `${FILES[sq.c]}${RANKS[sq.r]}`;
}

export function algebraicToCoord(text: string): SquareCoord | null {
  const clean = text.trim().toLowerCase();
  if (clean.length < 2) return null;
  const c = FILES.indexOf(clean[0]);
  const r = RANKS.indexOf(clean[1]);
  if (c === -1 || r === -1) return null;
  return { r, c };
}

export function createInitialChessState(): ChessState {
  const backRank: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board: (ChessPiece | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));

  for (let c = 0; c < 8; c++) {
    board[0][c] = { color: 'b', type: backRank[c] };
    board[1][c] = { color: 'b', type: 'p' };
    board[6][c] = { color: 'w', type: 'p' };
    board[7][c] = { color: 'w', type: backRank[c] };
  }

  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    history: [],
    capturedByWhite: [],
    capturedByBlack: [],
  };
}

function cloneBoard(board: (ChessPiece | null)[][]): (ChessPiece | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

export function findKing(board: (ChessPiece | null)[][], color: PieceColor): SquareCoord | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') {
        return { r, c };
      }
    }
  }
  return null;
}

export function isSquareAttacked(
  board: (ChessPiece | null)[][],
  r: number,
  c: number,
  byColor: PieceColor
): boolean {
  // Pawn attacks
  const pawnDir = byColor === 'w' ? 1 : -1; // Pawns of byColor attack from row r + pawnDir
  for (const dc of [-1, 1]) {
    const pr = r + pawnDir;
    const pc = c + dc;
    if (inBounds(pr, pc)) {
      const p = board[pr][pc];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }

  // Knight attacks
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = r + dr;
    const nc = c + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // King adjacency
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = r + dr;
      const kc = c + dc;
      if (inBounds(kr, kc)) {
        const p = board[kr][kc];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  // Orthogonal (Rook / Queen)
  const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of ortho) {
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Diagonal (Bishop / Queen)
  const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diag) {
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

export function isKingInCheck(board: (ChessPiece | null)[][], color: PieceColor): boolean {
  const kingSq = findKing(board, color);
  if (!kingSq) return false;
  return isSquareAttacked(board, kingSq.r, kingSq.c, color === 'w' ? 'b' : 'w');
}

function generatePseudoMovesForSquare(
  state: ChessState,
  r: number,
  c: number
): Omit<ChessMove, 'san'>[] {
  const piece = state.board[r][c];
  if (!piece || piece.color !== state.turn) return [];

  const moves: Omit<ChessMove, 'san'>[] = [];
  const enemy: PieceColor = piece.color === 'w' ? 'b' : 'w';

  const pushMove = (
    tr: number,
    tc: number,
    extra: Partial<Omit<ChessMove, 'san'>> = {}
  ) => {
    moves.push({
      from: { r, c },
      to: { r: tr, c: tc },
      piece: piece.type,
      color: piece.color,
      captured: state.board[tr][tc]?.type,
      ...extra,
    });
  };

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRow = piece.color === 'w' ? 6 : 1;
    const promoRow = piece.color === 'w' ? 0 : 7;

    // Forward 1
    if (inBounds(r + dir, c) && !state.board[r + dir][c]) {
      if (r + dir === promoRow) {
        for (const promo of ['q', 'r', 'b', 'n'] as PieceType[]) {
          pushMove(r + dir, c, { promotion: promo });
        }
      } else {
        pushMove(r + dir, c);
        // Forward 2
        if (r === startRow && !state.board[r + dir * 2][c]) {
          pushMove(r + dir * 2, c);
        }
      }
    }

    // Diagonal captures + En Passant
    for (const dc of [-1, 1]) {
      const tr = r + dir;
      const tc = c + dc;
      if (!inBounds(tr, tc)) continue;
      const target = state.board[tr][tc];
      if (target && target.color === enemy) {
        if (tr === promoRow) {
          for (const promo of ['q', 'r', 'b', 'n'] as PieceType[]) {
            pushMove(tr, tc, { promotion: promo });
          }
        } else {
          pushMove(tr, tc);
        }
      } else if (state.enPassant && state.enPassant.r === tr && state.enPassant.c === tc) {
        pushMove(tr, tc, { captured: 'p', isEnPassant: true });
      }
    }
  } else if (piece.type === 'n') {
    const jumps = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1],
    ];
    for (const [dr, dc] of jumps) {
      const tr = r + dr;
      const tc = c + dc;
      if (!inBounds(tr, tc)) continue;
      const target = state.board[tr][tc];
      if (!target || target.color === enemy) {
        pushMove(tr, tc);
      }
    }
  } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
    const dirs: [number, number][] = [];
    if (piece.type === 'b' || piece.type === 'q') {
      dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    }
    if (piece.type === 'r' || piece.type === 'q') {
      dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    }
    for (const [dr, dc] of dirs) {
      let tr = r + dr;
      let tc = c + dc;
      while (inBounds(tr, tc)) {
        const target = state.board[tr][tc];
        if (!target) {
          pushMove(tr, tc);
        } else {
          if (target.color === enemy) pushMove(tr, tc);
          break;
        }
        tr += dr;
        tc += dc;
      }
    }
  } else if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const tr = r + dr;
        const tc = c + dc;
        if (!inBounds(tr, tc)) continue;
        const target = state.board[tr][tc];
        if (!target || target.color === enemy) {
          pushMove(tr, tc);
        }
      }
    }

    // Castling
    const homeRow = piece.color === 'w' ? 7 : 0;
    if (r === homeRow && c === 4 && !isSquareAttacked(state.board, homeRow, 4, enemy)) {
      const canK = piece.color === 'w' ? state.castling.wK : state.castling.bK;
      const canQ = piece.color === 'w' ? state.castling.wQ : state.castling.bQ;

      if (
        canK &&
        !state.board[homeRow][5] &&
        !state.board[homeRow][6] &&
        state.board[homeRow][7]?.type === 'r' &&
        state.board[homeRow][7]?.color === piece.color &&
        !isSquareAttacked(state.board, homeRow, 5, enemy) &&
        !isSquareAttacked(state.board, homeRow, 6, enemy)
      ) {
        pushMove(homeRow, 6, { isCastleKing: true });
      }

      if (
        canQ &&
        !state.board[homeRow][3] &&
        !state.board[homeRow][2] &&
        !state.board[homeRow][1] &&
        state.board[homeRow][0]?.type === 'r' &&
        state.board[homeRow][0]?.color === piece.color &&
        !isSquareAttacked(state.board, homeRow, 3, enemy) &&
        !isSquareAttacked(state.board, homeRow, 2, enemy)
      ) {
        pushMove(homeRow, 2, { isCastleQueen: true });
      }
    }
  }

  return moves;
}

function applyMoveRaw(state: ChessState, move: Omit<ChessMove, 'san'>): ChessState {
  const nextBoard = cloneBoard(state.board);
  const { from, to } = move;
  const movingPiece = nextBoard[from.r][from.c]!;
  const enemy: PieceColor = state.turn === 'w' ? 'b' : 'w';

  nextBoard[from.r][from.c] = null;

  if (move.isEnPassant) {
    nextBoard[from.r][to.c] = null;
  }

  nextBoard[to.r][to.c] = {
    color: movingPiece.color,
    type: move.promotion || movingPiece.type,
  };

  if (move.isCastleKing) {
    nextBoard[from.r][5] = nextBoard[from.r][7];
    nextBoard[from.r][7] = null;
  } else if (move.isCastleQueen) {
    nextBoard[from.r][3] = nextBoard[from.r][0];
    nextBoard[from.r][0] = null;
  }

  const nextCastling = { ...state.castling };
  if (movingPiece.type === 'k') {
    if (movingPiece.color === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (movingPiece.type === 'r') {
    if (from.r === 7 && from.c === 7) nextCastling.wK = false;
    if (from.r === 7 && from.c === 0) nextCastling.wQ = false;
    if (from.r === 0 && from.c === 7) nextCastling.bK = false;
    if (from.r === 0 && from.c === 0) nextCastling.bQ = false;
  }
  if (to.r === 7 && to.c === 7) nextCastling.wK = false;
  if (to.r === 7 && to.c === 0) nextCastling.wQ = false;
  if (to.r === 0 && to.c === 7) nextCastling.bK = false;
  if (to.r === 0 && to.c === 0) nextCastling.bQ = false;

  let nextEp: SquareCoord | null = null;
  if (movingPiece.type === 'p' && Math.abs(to.r - from.r) === 2) {
    nextEp = { r: (from.r + to.r) / 2, c: from.c };
  }

  const capturedByWhite = [...state.capturedByWhite];
  const capturedByBlack = [...state.capturedByBlack];
  if (move.captured) {
    if (state.turn === 'w') capturedByWhite.push(move.captured);
    else capturedByBlack.push(move.captured);
  }

  return {
    board: nextBoard,
    turn: enemy,
    castling: nextCastling,
    enPassant: nextEp,
    halfMoveClock: movingPiece.type === 'p' || move.captured ? 0 : state.halfMoveClock + 1,
    fullMoveNumber: state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber,
    history: state.history,
    capturedByWhite,
    capturedByBlack,
  };
}

function buildSanString(
  rawMove: Omit<ChessMove, 'san'>,
  allPseudoLegal: Omit<ChessMove, 'san'>[],
  nextBoard: (ChessPiece | null)[][],
  nextTurn: PieceColor,
  opponentHasLegalMoves: boolean
): string {
  if (rawMove.isCastleKing) return 'O-O';
  if (rawMove.isCastleQueen) return 'O-O-O';

  const pieceChar = rawMove.piece === 'p' ? '' : rawMove.piece.toUpperCase();
  const dest = coordToAlgebraic(rawMove.to);
  let disambig = '';

  if (rawMove.piece !== 'p') {
    const siblings = allPseudoLegal.filter(
      (m) =>
        m.piece === rawMove.piece &&
        m.to.r === rawMove.to.r &&
        m.to.c === rawMove.to.c &&
        (m.from.r !== rawMove.from.r || m.from.c !== rawMove.from.c)
    );
    if (siblings.length > 0) {
      const sameFile = siblings.some((s) => s.from.c === rawMove.from.c);
      const sameRank = siblings.some((s) => s.from.r === rawMove.from.r);
      if (!sameFile) disambig = FILES[rawMove.from.c];
      else if (!sameRank) disambig = RANKS[rawMove.from.r];
      else disambig = coordToAlgebraic(rawMove.from);
    }
  } else if (rawMove.captured) {
    disambig = FILES[rawMove.from.c];
  }

  const cap = rawMove.captured ? 'x' : '';
  const promo = rawMove.promotion ? `=${rawMove.promotion.toUpperCase()}` : '';
  const inCheck = isKingInCheck(nextBoard, nextTurn);
  const suffix = inCheck ? (opponentHasLegalMoves ? '+' : '#') : '';

  return `${pieceChar}${disambig}${cap}${dest}${promo}${suffix}`;
}

export function getLegalMovesRaw(state: ChessState): Omit<ChessMove, 'san'>[] {
  const legal: Omit<ChessMove, 'san'>[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p || p.color !== state.turn) continue;
      const candidates = generatePseudoMovesForSquare(state, r, c);
      for (const m of candidates) {
        const after = applyMoveRaw(state, m);
        if (!isKingInCheck(after.board, state.turn)) {
          legal.push(m);
        }
      }
    }
  }
  return legal;
}

export function getLegalMoves(state: ChessState): ChessMove[] {
  const rawMoves = getLegalMovesRaw(state);
  return rawMoves.map((m) => {
    const after = applyMoveRaw(state, m);
    // Avoid infinite recursion: only need to know if opponent has >= 1 legal move
    const oppMoves = getLegalMovesRaw(after);
    const san = buildSanString(m, rawMoves, after.board, after.turn, oppMoves.length > 0);
    return { ...m, san };
  });
}

export function makeChessMove(state: ChessState, move: ChessMove): ChessState {
  const after = applyMoveRaw(state, move);
  return {
    ...after,
    history: [...state.history, move],
  };
}

export function getChessGameStatus(state: ChessState): ChessGameStatus {
  const legal = getLegalMovesRaw(state);
  const checked = isKingInCheck(state.board, state.turn);
  if (legal.length === 0) {
    return checked ? 'checkmate' : 'stalemate';
  }
  if (state.halfMoveClock >= 100) return 'draw';
  if (checked) return 'check';
  return 'playing';
}

const SPOKEN_RANKS: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
};

const PIECE_SPEECH_NAMES: Record<PieceType, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

function extractSpokenPieceType(text: string): PieceType | null {
  const lower = text.toLowerCase();
  if (/\b(knight|night|horse|ghoda)\b/.test(lower)) return 'n';
  if (/\b(bishop|oont|unt)\b/.test(lower)) return 'b';
  if (/\b(queen|rani|wazir)\b/.test(lower)) return 'q';
  if (/\b(king|raja)\b/.test(lower)) return 'k';
  if (/\b(rook|haathi|hathi|elephant)\b/.test(lower)) return 'r';
  if (/\b(pawn|pyada|sipahi)\b/.test(lower)) return 'p';
  return null;
}

function extractPromotionPiece(text: string): PieceType {
  const lower = text.toLowerCase();
  if (/\b(?:promot\w*|to|into|for|as|=)\s+(?:a\s+)?(?:knight|night|horse)\b|=n\b/.test(lower)) return 'n';
  if (/\b(?:promot\w*|to|into|for|as|=)\s+(?:a\s+)?rook\b|=r\b/.test(lower)) return 'r';
  if (/\b(?:promot\w*|to|into|for|as|=)\s+(?:a\s+)?bishop\b|=b\b/.test(lower)) return 'b';
  return 'q';
}

function normalizeSpokenCoords(raw: string): string {
  let text = raw.toLowerCase();
  for (const [word, digit] of Object.entries(SPOKEN_RANKS)) {
    text = text.replace(new RegExp(`\\b([a-h])[\\s-]+${word}\\b`, 'g'), `$1${digit}`);
  }
  return text;
}

/**
 * Formats a legal ChessMove into a crisp spoken phrase for Myraa's voice confirmation.
 */
export function describeChessMoveForSpeech(move: ChessMove): string {
  if (move.isCastleKing) return 'castle kingside';
  if (move.isCastleQueen) return 'castle queenside';
  const pieceWord = PIECE_SPEECH_NAMES[move.piece];
  const fromSq = coordToAlgebraic(move.from);
  const toSq = coordToAlgebraic(move.to);
  const action = move.captured ? `takes ${toSq}` : `to ${toSq}`;
  const promo = move.promotion ? `, promote to ${PIECE_SPEECH_NAMES[move.promotion]}` : '';
  const checkSuffix = move.san.endsWith('#')
    ? ', checkmate'
    : move.san.endsWith('+')
    ? ', check'
    : '';
  return `${pieceWord} from ${fromSq} ${action}${promo}${checkSuffix}`;
}

/**
 * Resolves natural spoken or algebraic move strings (e.g. "Myraa, move your knight to f3",
 * "e4", "e2 to e4", "bishop takes c6", "Nf3", "castle kingside")
 */
export function parseVoiceOrTextMove(state: ChessState, input: string): ChessMove | null {
  const legal = getLegalMoves(state);
  if (legal.length === 0) return null;

  const raw = input.trim();
  const normalized = normalizeSpokenCoords(raw);
  const norm = normalized.replace(/[^a-z0-9=+-]/g, '');

  // Castling voice phrases (check before generic rook/king matching)
  if (
    /\b(castle\s+king\s*side|short\s+castle|king\s*side\s+castle|castle\s+short|o-o|0-0)\b/i.test(normalized) &&
    !/o-o-o|0-0-0/i.test(normalized)
  ) {
    const m = legal.find((x) => x.isCastleKing);
    if (m) return m;
  }
  if (
    /\b(castle\s+queen\s*side|long\s+castle|queen\s*side\s+castle|castle\s+long|o-o-o|0-0-0)\b/i.test(normalized)
  ) {
    const m = legal.find((x) => x.isCastleQueen);
    if (m) return m;
  }

  // Direct SAN match (strip + / # / ! / ? for tolerance, check full string and last token)
  const cleanSan = (s: string) => s.replace(/[+#!?]/g, '').toLowerCase();
  const exactSan = legal.find((m) => cleanSan(m.san) === cleanSan(raw));
  if (exactSan) return exactSan;

  const lastToken = raw.split(/\s+/).pop() || '';
  if (lastToken.length >= 2 && lastToken.length <= 7) {
    const tokenSan = legal.find((m) => cleanSan(m.san) === cleanSan(lastToken));
    if (tokenSan) return tokenSan;
  }

  const promoPiece = extractPromotionPiece(normalized);
  const spokenPiece = extractSpokenPieceType(normalized);
  const wantsCapture = /\b(takes?|captures?|x|maro|kaato)\b/i.test(normalized);

  // Extract coordinates like e2, f3, c6
  const sqMatches = normalized.match(/\b[a-h][1-8]\b/g) || normalized.match(/[a-h][1-8]/g);

  // Coordinate pair like "e2 to e4" or "knight from g1 to f3"
  if (sqMatches && sqMatches.length >= 2) {
    const from = algebraicToCoord(sqMatches[0]);
    const to = algebraicToCoord(sqMatches[1]);
    if (from && to) {
      const match = legal.find(
        (m) =>
          m.from.r === from.r &&
          m.from.c === from.c &&
          m.to.r === to.r &&
          m.to.c === to.c &&
          (!spokenPiece || m.piece === spokenPiece) &&
          (!m.promotion || m.promotion === promoPiece)
      );
      if (match) return match;
    }
  }

  // Single destination square match (supports natural language like "Myraa, move your knight to f3")
  if (sqMatches && sqMatches.length === 1) {
    const to = algebraicToCoord(sqMatches[0]);
    if (to) {
      let destMatches = legal.filter(
        (m) => m.to.r === to.r && m.to.c === to.c && (!m.promotion || m.promotion === promoPiece)
      );

      if (spokenPiece) {
        const byPiece = destMatches.filter((m) => m.piece === spokenPiece);
        if (byPiece.length > 0) destMatches = byPiece;
      }

      if (wantsCapture) {
        const capMoves = destMatches.filter((m) => Boolean(m.captured));
        if (capMoves.length > 0) destMatches = capMoves;
      }

      // Check for optional origin file hint e.g. "b knight to d2" or "c rook to e1"
      const fileHintMatch = normalized.match(/\b([a-h])\s+(?:knight|night|rook|bishop|queen|pawn)\b/);
      if (fileHintMatch && destMatches.length > 1) {
        const hintCol = FILES.indexOf(fileHintMatch[1]);
        const byCol = destMatches.filter((m) => m.from.c === hintCol);
        if (byCol.length > 0) destMatches = byCol;
      }

      if (destMatches.length === 1) return destMatches[0];
      if (spokenPiece && destMatches.length > 1) return destMatches[0];

      const pawnMove = destMatches.find((m) => m.piece === 'p');
      if (pawnMove && norm.length <= 3) return pawnMove;
    }
  }

  return null;
}

// ============================================================================
// Chess AI Engine (Negamax + Alpha-Beta + Piece-Square Positional Heuristics)
// ============================================================================

const PIECE_VALUES: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 25, 25, 10, 5, 5],
  [0, 0, 0, 20, 20, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -20, -20, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 8, 12, 12, 8, 0, -10],
  [-10, 6, 6, 14, 14, 6, 6, -10],
  [-10, 0, 12, 14, 14, 12, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 6, 0, 0, 0, 0, 6, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [8, 16, 16, 16, 16, 16, 16, 8],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 4, 8, 8, 4, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 6, 6, 5, 0, -5],
  [0, 0, 5, 6, 6, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_MID_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, -5, -5, 0, 20, 20],
  [20, 32, 12, 0, 0, 12, 32, 20],
];

const KING_END_PST = [
  [-50, -40, -30, -20, -20, -30, -40, -50],
  [-30, -20, -10, 0, 0, -10, -20, -30],
  [-30, -10, 20, 30, 30, 20, -10, -30],
  [-30, -10, 30, 42, 42, 30, -10, -30],
  [-30, -10, 30, 42, 42, 30, -10, -30],
  [-30, -10, 20, 30, 30, 20, -10, -30],
  [-30, -30, 0, 0, 0, 0, -30, -30],
  [-50, -30, -30, -30, -30, -30, -30, -50],
];

function evaluateBoard(board: (ChessPiece | null)[][], perspective: PieceColor): number {
  let score = 0;
  let wBishops = 0;
  let bBishops = 0;
  let nonKingMaterial = 0;
  const wPawnsByFile = [0, 0, 0, 0, 0, 0, 0, 0];
  const bPawnsByFile = [0, 0, 0, 0, 0, 0, 0, 0];
  const wPawnRows: number[][] = [[], [], [], [], [], [], [], []];
  const bPawnRows: number[][] = [[], [], [], [], [], [], [], []];
  let wKing: SquareCoord | null = null;
  let bKing: SquareCoord | null = null;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.type !== 'k' && p.type !== 'p') {
        nonKingMaterial += PIECE_VALUES[p.type];
      }
      if (p.type === 'b') {
        if (p.color === 'w') wBishops++;
        else bBishops++;
      } else if (p.type === 'p') {
        if (p.color === 'w') {
          wPawnsByFile[c]++;
          wPawnRows[c].push(r);
        } else {
          bPawnsByFile[c]++;
          bPawnRows[c].push(r);
        }
      } else if (p.type === 'k') {
        if (p.color === 'w') wKing = { r, c };
        else bKing = { r, c };
      }
    }
  }

  const isEndgame = nonKingMaterial <= 2600;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const pstRow = p.color === 'w' ? r : 7 - r;
      let posBonus = 0;

      if (p.type === 'p') {
        posBonus = PAWN_PST[pstRow][c];
        // Passed pawn evaluation
        if (p.color === 'w') {
          let blocked = false;
          for (let adj = Math.max(0, c - 1); adj <= Math.min(7, c + 1); adj++) {
            for (const br of bPawnRows[adj]) {
              if (br < r) {
                blocked = true;
                break;
              }
            }
            if (blocked) break;
          }
          if (!blocked) {
            const rankBonus = [0, 95, 65, 42, 26, 16, 10, 0][r];
            posBonus += isEndgame ? Math.round(rankBonus * 1.4) : rankBonus;
          }
        } else {
          let blocked = false;
          for (let adj = Math.max(0, c - 1); adj <= Math.min(7, c + 1); adj++) {
            for (const wr of wPawnRows[adj]) {
              if (wr > r) {
                blocked = true;
                break;
              }
            }
            if (blocked) break;
          }
          if (!blocked) {
            const rankBonus = [0, 10, 16, 26, 42, 65, 95, 0][r];
            posBonus += isEndgame ? Math.round(rankBonus * 1.4) : rankBonus;
          }
        }
      } else if (p.type === 'n') {
        posBonus = KNIGHT_PST[pstRow][c];
      } else if (p.type === 'b') {
        posBonus = BISHOP_PST[pstRow][c];
      } else if (p.type === 'r') {
        posBonus = ROOK_PST[pstRow][c];
        const friendlyPawns = p.color === 'w' ? wPawnsByFile[c] : bPawnsByFile[c];
        const enemyPawns = p.color === 'w' ? bPawnsByFile[c] : wPawnsByFile[c];
        if (friendlyPawns === 0 && enemyPawns === 0) posBonus += 22;
        else if (friendlyPawns === 0) posBonus += 11;
      } else if (p.type === 'q') {
        posBonus = QUEEN_PST[pstRow][c];
      } else if (p.type === 'k') {
        posBonus = isEndgame ? KING_END_PST[pstRow][c] : KING_MID_PST[pstRow][c];
      }

      const val = PIECE_VALUES[p.type] + posBonus;
      score += p.color === perspective ? val : -val;
    }
  }

  // Bishop pair bonus
  const bishopPairEdge = (wBishops >= 2 ? 36 : 0) - (bBishops >= 2 ? 36 : 0);
  score += perspective === 'w' ? bishopPairEdge : -bishopPairEdge;

  // Pawn structure: doubled and isolated pawn penalties
  let pawnStruct = 0;
  for (let c = 0; c < 8; c++) {
    if (wPawnsByFile[c] > 1) pawnStruct -= (wPawnsByFile[c] - 1) * 16;
    if (bPawnsByFile[c] > 1) pawnStruct += (bPawnsByFile[c] - 1) * 16;
    if (wPawnsByFile[c] > 0) {
      const hasNeighbor =
        (c > 0 && wPawnsByFile[c - 1] > 0) || (c < 7 && wPawnsByFile[c + 1] > 0);
      if (!hasNeighbor) pawnStruct -= 14;
    }
    if (bPawnsByFile[c] > 0) {
      const hasNeighbor =
        (c > 0 && bPawnsByFile[c - 1] > 0) || (c < 7 && bPawnsByFile[c + 1] > 0);
      if (!hasNeighbor) pawnStruct += 14;
    }
  }
  score += perspective === 'w' ? pawnStruct : -pawnStruct;

  // Middlegame King Pawn-Shield Safety
  if (!isEndgame) {
    let shield = 0;
    if (wKing && wKing.r >= 6) {
      for (let dc = -1; dc <= 1; dc++) {
        const sc = wKing.c + dc;
        if (sc >= 0 && sc < 8) {
          const p1 = board[wKing.r - 1]?.[sc];
          if (p1?.color === 'w' && p1.type === 'p') shield += 13;
          else if (board[wKing.r - 2]?.[sc]?.color === 'w' && board[wKing.r - 2]?.[sc]?.type === 'p') {
            shield += 6;
          }
        }
      }
    }
    if (bKing && bKing.r <= 1) {
      for (let dc = -1; dc <= 1; dc++) {
        const sc = bKing.c + dc;
        if (sc >= 0 && sc < 8) {
          const p1 = board[bKing.r + 1]?.[sc];
          if (p1?.color === 'b' && p1.type === 'p') shield -= 13;
          else if (board[bKing.r + 2]?.[sc]?.color === 'b' && board[bKing.r + 2]?.[sc]?.type === 'p') {
            shield -= 6;
          }
        }
      }
    }
    score += perspective === 'w' ? shield : -shield;
  }

  return score;
}

function moveCoordKey(m: Omit<ChessMove, 'san'>): string {
  return `${m.from.r}${m.from.c}${m.to.r}${m.to.c}${m.promotion || ''}`;
}

function hashChessState(state: ChessState): string {
  let s = state.turn;
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          s += empty;
          empty = 0;
        }
        s += p.color === 'w' ? p.type.toUpperCase() : p.type;
      }
    }
    if (empty > 0) s += empty;
    if (r < 7) s += '/';
  }
  s += `|${state.castling.wK ? 1 : 0}${state.castling.wQ ? 1 : 0}${state.castling.bK ? 1 : 0}${state.castling.bQ ? 1 : 0}`;
  if (state.enPassant) s += `|${state.enPassant.r}${state.enPassant.c}`;
  return s;
}

interface TTEntry {
  depth: number;
  score: number;
  flag: 'EXACT' | 'LOWER' | 'UPPER';
  bestKey?: string;
}

interface SearchContext {
  tt: Map<string, TTEntry>;
  killers: string[][];
  deadlineMs: number;
  aborted: boolean;
  nodes: number;
}

function orderMoves(
  moves: Omit<ChessMove, 'san'>[],
  ttBestKey?: string,
  killerPair?: string[]
): Omit<ChessMove, 'san'>[] {
  const scoreOf = (m: Omit<ChessMove, 'san'>): number => {
    const key = moveCoordKey(m);
    if (ttBestKey && key === ttBestKey) return 1_000_000;
    let s = 0;
    if (m.captured) {
      s += 50_000 + PIECE_VALUES[m.captured] * 12 - PIECE_VALUES[m.piece];
    }
    if (m.promotion) {
      s += 40_000 + PIECE_VALUES[m.promotion];
    }
    if (!m.captured && killerPair) {
      if (killerPair[0] === key) s += 22_000;
      else if (killerPair[1] === key) s += 18_000;
    }
    if (m.isCastleKing || m.isCastleQueen) s += 450;
    // Slight center control tiebreak
    if (m.to.r >= 2 && m.to.r <= 5 && m.to.c >= 2 && m.to.c <= 5) s += 35;
    return s;
  };
  return [...moves].sort((a, b) => scoreOf(b) - scoreOf(a));
}

function quiesce(
  state: ChessState,
  alpha: number,
  beta: number,
  qDepth: number,
  ctx?: SearchContext
): number {
  if (ctx) {
    ctx.nodes++;
    if ((ctx.nodes & 255) === 0 && Date.now() >= ctx.deadlineMs) {
      ctx.aborted = true;
      return alpha;
    }
  }

  const inCheck = isKingInCheck(state.board, state.turn);
  const standPat = evaluateBoard(state.board, state.turn);
  if (qDepth <= 0) return standPat;

  if (!inCheck) {
    if (standPat >= beta) return beta;
    if (alpha < standPat) alpha = standPat;
  }

  const allLegal = getLegalMovesRaw(state);
  if (allLegal.length === 0) {
    return inCheck ? -100000 : 0;
  }

  const candidates = inCheck
    ? orderMoves(allLegal)
    : orderMoves(allLegal.filter((m) => Boolean(m.captured || m.promotion)));

  for (const m of candidates) {
    // Delta pruning when not in check and not promoting
    if (!inCheck && !m.promotion && m.captured && standPat + PIECE_VALUES[m.captured] + 220 < alpha) {
      continue;
    }
    const next = applyMoveRaw(state, m);
    const score = -quiesce(next, -beta, -alpha, qDepth - 1, ctx);
    if (ctx?.aborted) return alpha;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

function negamax(
  state: ChessState,
  depth: number,
  alpha: number,
  beta: number,
  qDepth = 2,
  ctx?: SearchContext,
  ply = 0,
  extensionsLeft = 1
): number {
  if (ctx) {
    ctx.nodes++;
    if ((ctx.nodes & 255) === 0 && Date.now() >= ctx.deadlineMs) {
      ctx.aborted = true;
      return alpha;
    }
  }

  const alphaOrig = alpha;
  let ttBestKey: string | undefined;
  let stateKey = '';

  if (ctx) {
    stateKey = hashChessState(state);
    const hit = ctx.tt.get(stateKey);
    if (hit) {
      ttBestKey = hit.bestKey;
      if (hit.depth >= depth) {
        if (hit.flag === 'EXACT') return hit.score;
        if (hit.flag === 'LOWER' && hit.score > alpha) alpha = hit.score;
        else if (hit.flag === 'UPPER' && hit.score < beta) beta = hit.score;
        if (alpha >= beta) return hit.score;
      }
    }
  }

  const moves = getLegalMovesRaw(state);
  if (moves.length === 0) {
    if (isKingInCheck(state.board, state.turn)) {
      return -100000 - (20 - ply) * 10;
    }
    return 0; // Stalemate
  }

  const inCheck = isKingInCheck(state.board, state.turn);
  let effectiveDepth = depth;
  if (inCheck && extensionsLeft > 0) {
    effectiveDepth += 1;
  }

  if (effectiveDepth <= 0) {
    return qDepth > 0
      ? quiesce(state, alpha, beta, qDepth, ctx)
      : evaluateBoard(state.board, state.turn);
  }

  let best = -Infinity;
  let bestMoveKey = '';
  const killerPair = ctx?.killers[ply];
  const ordered = orderMoves(moves, ttBestKey, killerPair);

  for (const m of ordered) {
    const next = applyMoveRaw(state, m);
    const val = -negamax(
      next,
      effectiveDepth - 1,
      -beta,
      -alpha,
      qDepth,
      ctx,
      ply + 1,
      inCheck ? Math.max(0, extensionsLeft - 1) : extensionsLeft
    );
    if (ctx?.aborted) return best === -Infinity ? alpha : best;

    if (val > best) {
      best = val;
      bestMoveKey = moveCoordKey(m);
    }
    if (val > alpha) alpha = val;
    if (alpha >= beta) {
      if (ctx && !m.captured) {
        const key = moveCoordKey(m);
        if (!ctx.killers[ply]) ctx.killers[ply] = [];
        if (ctx.killers[ply][0] !== key) {
          ctx.killers[ply] = [key, ctx.killers[ply][0] || ''];
        }
      }
      break;
    }
  }

  if (ctx && !ctx.aborted && ctx.tt.size < 30000) {
    let flag: TTEntry['flag'] = 'EXACT';
    if (best <= alphaOrig) flag = 'UPPER';
    else if (best >= beta) flag = 'LOWER';
    ctx.tt.set(stateKey, {
      depth: effectiveDepth,
      score: best,
      flag,
      bestKey: bestMoveKey || ttBestKey,
    });
  }

  return best;
}

export interface ChessAiSelection {
  move: ChessMove;
  isBookMove: boolean;
  eco?: string;
  openingName?: string;
}

export function chooseChessAiMoveWithBook(
  state: ChessState,
  difficulty: ChessDifficulty = 'intermediate'
): ChessAiSelection | null {
  const legal = getLegalMoves(state);
  if (legal.length === 0) return null;
  if (legal.length === 1) return { move: legal[0], isBookMove: false };

  const tier = normalizeDifficulty(difficulty);

  // Consult standard ECO Opening Book first (depth capped by difficulty tier)
  const historySans = state.history.map((m) => m.san);
  const bookHit = lookupOpeningBookMove(historySans, legal, tier);
  if (bookHit) {
    return {
      move: bookHit.move,
      isBookMove: true,
      eco: bookHit.eco,
      openingName: bookHit.name,
    };
  }

  // Beginner: depth 1, no quiescence, light human-like randomness
  if (tier === 'beginner') {
    const ordered = orderMoves(legal) as ChessMove[];
    const scored = ordered
      .map((m) => {
        const next = applyMoveRaw(state, m);
        const score = -negamax(next, 0, -Infinity, Infinity, 0) + (Math.random() * 14 - 7);
        return { move: m, score };
      })
      .sort((a, b) => b.score - a.score);

    if (scored.length > 2 && Math.random() < 0.32) {
      const pool = scored.slice(0, Math.min(4, scored.length));
      return { move: pool[Math.floor(Math.random() * pool.length)].move, isBookMove: false };
    }
    return { move: scored[0].move, isBookMove: false };
  }

  // Intermediate: depth 2 + tactical quiescence
  if (tier === 'intermediate') {
    const ordered = orderMoves(legal) as ChessMove[];
    let bestMove = ordered[0];
    let bestScore = -Infinity;
    let alpha = -Infinity;
    const beta = Infinity;

    for (const m of ordered) {
      const next = applyMoveRaw(state, m);
      const score = -negamax(next, 1, -beta, -alpha, 3) + (Math.random() * 3 - 1.5);
      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
      if (score > alpha) alpha = score;
    }
    return { move: bestMove, isBookMove: false };
  }

  // Advanced & Expert: Iterative Deepening + TT + Killer Moves + Check Extensions
  const nonKingCount = countNonKingPieces(state);
  const maxDepth =
    tier === 'expert'
      ? nonKingCount <= 5
        ? 6
        : nonKingCount <= 8
        ? 5
        : 4
      : nonKingCount <= 6
      ? 4
      : 3;
  const qDepth = tier === 'expert' ? 5 : 4;
  const timeBudgetMs = tier === 'expert' ? 750 : 420;

  const ctx: SearchContext = {
    tt: new Map(),
    killers: Array.from({ length: 16 }, () => []),
    deadlineMs: Date.now() + timeBudgetMs,
    aborted: false,
    nodes: 0,
  };

  let bestMoveOverall = (orderMoves(legal) as ChessMove[])[0];

  for (let currentDepth = 1; currentDepth <= maxDepth; currentDepth++) {
    let iterBestMove = bestMoveOverall;
    let iterBestScore = -Infinity;
    let alpha = -Infinity;
    const beta = Infinity;

    const rootMoves = orderMoves(
      legal,
      moveCoordKey(bestMoveOverall),
      ctx.killers[0]
    ) as ChessMove[];

    for (const m of rootMoves) {
      const next = applyMoveRaw(state, m);
      const score = -negamax(
        next,
        currentDepth - 1,
        -beta,
        -alpha,
        qDepth,
        ctx,
        1,
        tier === 'expert' ? 1 : 0
      );

      if (ctx.aborted) break;

      if (score > iterBestScore) {
        iterBestScore = score;
        iterBestMove = m;
      }
      if (score > alpha) {
        alpha = score;
      }
    }

    if (ctx.aborted) break;

    bestMoveOverall = iterBestMove;
    // Early exit if forced checkmate found
    if (iterBestScore >= 90000) break;
  }

  return { move: bestMoveOverall, isBookMove: false };
}

export function chooseChessAiMove(
  state: ChessState,
  difficulty: ChessDifficulty = 'intermediate'
): ChessMove | null {
  return chooseChessAiMoveWithBook(state, difficulty)?.move ?? null;
}

export const MOVE_QUALITY_INFO: Record<
  MoveQuality,
  { symbol: string; label: string }
> = {
  brilliant: { symbol: '!!', label: 'Brilliant' },
  great: { symbol: '!', label: 'Great' },
  best: { symbol: '★', label: 'Best' },
  good: { symbol: '✓', label: 'Good' },
  inaccuracy: { symbol: '?!', label: 'Inaccuracy' },
  mistake: { symbol: '?', label: 'Mistake' },
  miss: { symbol: '✕', label: 'Miss' },
  blunder: { symbol: '??', label: 'Blunder' },
};

const FULL_PIECE_NAMES: Record<PieceType, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

function getSquareAttackers(
  board: (ChessPiece | null)[][],
  r: number,
  c: number,
  byColor: PieceColor
): Array<{ type: PieceType; r: number; c: number }> {
  const attackers: Array<{ type: PieceType; r: number; c: number }> = [];

  // Pawns
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = r + pawnDir;
    const pc = c + dc;
    if (inBounds(pr, pc)) {
      const p = board[pr][pc];
      if (p && p.color === byColor && p.type === 'p') {
        attackers.push({ type: 'p', r: pr, c: pc });
      }
    }
  }

  // Knights
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = r + dr;
    const nc = c + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.type === 'n') {
        attackers.push({ type: 'n', r: nr, c: nc });
      }
    }
  }

  // King
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = r + dr;
      const kc = c + dc;
      if (inBounds(kr, kc)) {
        const p = board[kr][kc];
        if (p && p.color === byColor && p.type === 'k') {
          attackers.push({ type: 'k', r: kr, c: kc });
        }
      }
    }
  }

  // Orthogonal sliders (Rook / Queen)
  const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of ortho) {
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) {
          attackers.push({ type: p.type, r: nr, c: nc });
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Diagonal sliders (Bishop / Queen)
  const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diag) {
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) {
          attackers.push({ type: p.type, r: nr, c: nc });
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return attackers;
}

function findDirectThreatsFromSquare(
  board: (ChessPiece | null)[][],
  fromR: number,
  fromC: number,
  moverColor: PieceColor
): Array<{ type: PieceType; sq: string; undefended: boolean }> {
  const movedPiece = board[fromR][fromC];
  if (!movedPiece || movedPiece.color !== moverColor) return [];
  const enemy: PieceColor = moverColor === 'w' ? 'b' : 'w';
  const threats: Array<{ type: PieceType; sq: string; undefended: boolean }> = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const target = board[r][c];
      if (!target || target.color !== enemy || target.type === 'p') continue;
      const attackers = getSquareAttackers(board, r, c, moverColor);
      if (attackers.some((a) => a.r === fromR && a.c === fromC)) {
        const defenders = getSquareAttackers(board, r, c, enemy);
        threats.push({
          type: target.type,
          sq: coordToAlgebraic({ r, c }),
          undefended: defenders.length === 0,
        });
      }
    }
  }

  return threats.sort((a, b) => PIECE_VALUES[b.type] - PIECE_VALUES[a.type]);
}

function buildMoveTacticalDetails(
  prevState: ChessState,
  afterPlayed: ChessState,
  playedMove: ChessMove,
  bestMove: ChessMove,
  bestScore: number,
  playedScore: number,
  cpLoss: number,
  quality: MoveQuality
): { blunderOrOpportunity: string; tacticalAdvice: string } {
  const mover = prevState.turn;
  const enemy: PieceColor = mover === 'w' ? 'b' : 'w';
  const movedType = playedMove.promotion || playedMove.piece;
  const movedName = FULL_PIECE_NAMES[movedType];
  const toSq = coordToAlgebraic(playedMove.to);
  const bestSpoken = describeChessMoveForSpeech(bestMove);
  const isSeriousError =
    quality === 'blunder' || quality === 'mistake' || quality === 'miss';

  // 1. Check moved piece safety on destination square
  const destEnemyAttackers = getSquareAttackers(
    afterPlayed.board,
    playedMove.to.r,
    playedMove.to.c,
    enemy
  );
  const destFriendlyDefenders = getSquareAttackers(
    afterPlayed.board,
    playedMove.to.r,
    playedMove.to.c,
    mover
  );
  const lowestAttacker = destEnemyAttackers.reduce<{ type: PieceType; val: number } | null>(
    (min, a) => {
      const v = PIECE_VALUES[a.type];
      return !min || v < min.val ? { type: a.type, val: v } : min;
    },
    null
  );
  const capturedVal = playedMove.captured ? PIECE_VALUES[playedMove.captured] : 0;
  const movedVal = PIECE_VALUES[movedType];
  const movedPieceHung =
    movedType !== 'k' &&
    destEnemyAttackers.length > 0 &&
    (destFriendlyDefenders.length === 0
      ? movedVal > capturedVal
      : Boolean(lowestAttacker && lowestAttacker.val < movedVal && movedVal - lowestAttacker.val > capturedVal));

  // 2. Check for another exposed/hanging valuable piece left behind
  let hangingOther: { type: PieceType; sq: string; undefended: boolean } | null = null;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (r === playedMove.to.r && c === playedMove.to.c) continue;
      const cell = afterPlayed.board[r][c];
      if (!cell || cell.color !== mover || cell.type === 'p' || cell.type === 'k') continue;
      const eAtk = getSquareAttackers(afterPlayed.board, r, c, enemy);
      if (eAtk.length === 0) continue;
      const fDef = getSquareAttackers(afterPlayed.board, r, c, mover);
      const minAtkVal = Math.min(...eAtk.map((a) => PIECE_VALUES[a.type]));
      if (fDef.length === 0 || minAtkVal < PIECE_VALUES[cell.type]) {
        if (!hangingOther || PIECE_VALUES[cell.type] > PIECE_VALUES[hangingOther.type]) {
          hangingOther = { type: cell.type, sq: coordToAlgebraic({ r, c }), undefended: fDef.length === 0 };
        }
      }
    }
  }

  // 3. Check positive threats created by the played move
  const createdThreats = findDirectThreatsFromSquare(
    afterPlayed.board,
    playedMove.to.r,
    playedMove.to.c,
    mover
  );

  // Build blunderOrOpportunity
  let blunderOrOpportunity = '';
  if (bestScore >= 50000 && playedScore < 50000) {
    blunderOrOpportunity = `Missed a forced checkmate starting with ${bestSpoken} (${bestMove.san}).`;
  } else if (playedScore <= -50000 && bestScore > -50000) {
    blunderOrOpportunity = `Walked into a forced checkmate threat; ${bestSpoken} (${bestMove.san}) was needed to stay safe.`;
  } else if (movedPieceHung && isSeriousError) {
    const atkName = lowestAttacker ? FULL_PIECE_NAMES[lowestAttacker.type] : 'enemy piece';
    blunderOrOpportunity =
      destFriendlyDefenders.length === 0
        ? `Your ${movedName} on ${toSq} is undefended and can be captured by a ${atkName}.`
        : `Moving your ${movedName} to ${toSq} exposes it to a lower-value ${atkName}.`;
  } else if (hangingOther && isSeriousError) {
    blunderOrOpportunity = `Leaves your ${FULL_PIECE_NAMES[hangingOther.type]} on ${hangingOther.sq} ${
      hangingOther.undefended ? 'undefended and hanging' : 'under heavy attack'
    }.`;
  } else if (bestMove.captured && !playedMove.captured && cpLoss >= 180) {
    blunderOrOpportunity = `Missed winning the ${FULL_PIECE_NAMES[bestMove.captured]} with ${bestSpoken} (${bestMove.san}).`;
  } else if (quality === 'miss') {
    blunderOrOpportunity = `Missed a sharp tactical opportunity: ${bestSpoken} (${bestMove.san}) built a decisive advantage.`;
  } else if (quality === 'blunder' || quality === 'mistake') {
    blunderOrOpportunity = `Lost tactical ground (~${Math.max(1, Math.round(cpLoss / 100))} pawn swing); ${bestSpoken} (${bestMove.san}) kept your position much tighter.`;
  } else if (quality === 'inaccuracy') {
    blunderOrOpportunity = `${bestSpoken} (${bestMove.san}) was slightly stronger here for piece activity.`;
  } else if (quality === 'brilliant') {
    blunderOrOpportunity = `Bold tactical sacrifice on ${toSq} that opens strong winning lines!`;
  } else if (createdThreats.length >= 2) {
    blunderOrOpportunity = `Sharp double attack! Your ${movedName} on ${toSq} threatens both the ${FULL_PIECE_NAMES[createdThreats[0].type]} on ${createdThreats[0].sq} and ${FULL_PIECE_NAMES[createdThreats[1].type]} on ${createdThreats[1].sq}.`;
  } else if (createdThreats.length === 1) {
    blunderOrOpportunity = `Active move — your ${movedName} on ${toSq} immediately pressures the ${FULL_PIECE_NAMES[createdThreats[0].type]} on ${createdThreats[0].sq}.`;
  } else if (playedMove.isCastleKing || playedMove.isCastleQueen) {
    blunderOrOpportunity = `Tucks your King into safety and brings the Rook toward open central files.`;
  } else if (playedMove.captured) {
    blunderOrOpportunity = `Clean capture of the ${FULL_PIECE_NAMES[playedMove.captured]} on ${toSq}.`;
  } else {
    blunderOrOpportunity = `Solid positional move with ${movedName} to ${toSq}.`;
  }

  // Build actionable tacticalAdvice
  const nonKings = countNonKingPieces(afterPlayed);
  const plyNum = prevState.history.length + 1;
  const kingSq = findKing(afterPlayed.board, mover);
  const uncastledOpening =
    plyNum <= 14 &&
    !playedMove.isCastleKing &&
    !playedMove.isCastleQueen &&
    kingSq !== null &&
    kingSq.c === 4 &&
    ((mover === 'w' && kingSq.r === 7 && (prevState.castling.wK || prevState.castling.wQ)) ||
      (mover === 'b' && kingSq.r === 0 && (prevState.castling.bK || prevState.castling.bQ)));

  let tacticalAdvice = '';
  if (movedPieceHung) {
    tacticalAdvice = `Always double-check whether your destination square ${toSq} is defended before moving there.`;
  } else if (hangingOther) {
    tacticalAdvice = `Scan all your pieces after a threat — guard or relocate your ${FULL_PIECE_NAMES[hangingOther.type]} on ${hangingOther.sq} next.`;
  } else if (bestScore >= 50000 && playedScore < 50000) {
    tacticalAdvice = `Check forcing checks around the enemy King first before settling for quiet moves.`;
  } else if (isSeriousError) {
    tacticalAdvice = `Look at ${bestMove.san} next time — prioritize checks, captures, and undefended targets first.`;
  } else if (quality === 'inaccuracy') {
    tacticalAdvice = `Watch your counterplay options; playing ${bestMove.san} would have kept tighter control over key squares.`;
  } else if (createdThreats.length > 0) {
    tacticalAdvice = `Keep pressing the initiative and bring another piece into the attack.`;
  } else if (uncastledOpening) {
    tacticalAdvice = `Develop your remaining minor pieces toward the center and castle soon to protect your King.`;
  } else if (nonKings <= 4) {
    tacticalAdvice = `In the endgame, bring your King toward the center and push passed pawns carefully.`;
  } else if (playedMove.isCastleKing || playedMove.isCastleQueen) {
    tacticalAdvice = `Great King safety — now connect your Rooks and challenge the central files.`;
  } else {
    tacticalAdvice = `Keep your pieces coordinated and watch for tactical forks or open diagonals.`;
  }

  return { blunderOrOpportunity, tacticalAdvice };
}

/**
 * Classifies a player's move (Brilliant, Great, Best, Good, Inaccuracy, Mistake, Miss, Blunder)
 * by comparing its tactical continuation score against the best available legal move.
 */
export function evaluatePlayerMove(
  prevState: ChessState,
  playedMove: ChessMove
): MoveEvaluation {
  const historySans = prevState.history.map((m) => m.san);
  const legal = getLegalMoves(prevState);
  const playedSpoken = describeChessMoveForSpeech(playedMove);

  if (isKnownBookMove(historySans, playedMove.san)) {
    const afterBook = applyMoveRaw(prevState, playedMove);
    const bookThreats = findDirectThreatsFromSquare(
      afterBook.board,
      playedMove.to.r,
      playedMove.to.c,
      prevState.turn
    );
    return {
      quality: 'best',
      symbol: '★',
      label: 'Book Best',
      cpLoss: 0,
      bestSan: playedMove.san,
      bestSpoken: playedSpoken,
      playedSan: playedMove.san,
      summary: `${playedMove.san} (★) — Sound opening book theory.`,
      blunderOrOpportunity:
        bookThreats.length > 0
          ? `Mainline opening move (${playedMove.san}) that immediately puts pressure on the ${FULL_PIECE_NAMES[bookThreats[0].type]}.`
          : `Strong opening book theory with ${playedMove.san}, contesting the center cleanly.`,
      tacticalAdvice:
        'Keep developing Knights and Bishops smoothly and prepare to castle for King safety.',
    };
  }

  if (legal.length === 0) {
    return {
      quality: 'good',
      symbol: '✓',
      label: 'Good',
      cpLoss: 0,
      bestSan: playedMove.san,
      bestSpoken: playedSpoken,
      playedSan: playedMove.san,
      summary: `${playedMove.san} is a solid move.`,
      blunderOrOpportunity: `Solid move with ${playedSpoken}.`,
      tacticalAdvice: 'Stay alert for opponent counterplay and piece safety.',
    };
  }

  const staticEvalBefore = evaluateBoard(prevState.board, prevState.turn);
  const scored: Array<{ move: ChessMove; score: number }> = [];

  for (const m of legal) {
    const next = applyMoveRaw(prevState, m);
    const score = -negamax(next, 1, -Infinity, Infinity, 3);
    scored.push({ move: m, score });
  }

  scored.sort((a, b) => b.score - a.score);

  const bestEntry = scored[0];
  const secondBestScore = scored.length > 1 ? scored[1].score : bestEntry.score;
  const playedEntry = scored.find(
    (s) =>
      s.move.from.r === playedMove.from.r &&
      s.move.from.c === playedMove.from.c &&
      s.move.to.r === playedMove.to.r &&
      s.move.to.c === playedMove.to.c &&
      s.move.promotion === playedMove.promotion
  ) || { move: playedMove, score: bestEntry.score };

  const bestScore = bestEntry.score;
  const playedScore = playedEntry.score;
  const cpLoss = Math.max(0, Math.round(bestScore - playedScore));
  const bestSan = bestEntry.move.san;
  const bestSpoken = describeChessMoveForSpeech(bestEntry.move);

  // Detect sound tactical sacrifice for Brilliant (!!)
  const afterPlayed = applyMoveRaw(prevState, playedMove);
  const enemy: PieceColor = prevState.turn === 'w' ? 'b' : 'w';
  const pieceValue = PIECE_VALUES[playedMove.piece];
  const capturedValue = playedMove.captured ? PIECE_VALUES[playedMove.captured] : 0;
  const landsUnderAttack = isSquareAttacked(
    afterPlayed.board,
    playedMove.to.r,
    playedMove.to.c,
    enemy
  );
  const isMaterialSacrifice =
    playedMove.piece !== 'p' &&
    playedMove.piece !== 'k' &&
    landsUnderAttack &&
    pieceValue >= capturedValue + 180;

  let quality: MoveQuality = 'good';

  if (
    cpLoss <= 25 &&
    isMaterialSacrifice &&
    playedScore >= Math.max(80, staticEvalBefore - 30)
  ) {
    quality = 'brilliant';
  } else if (
    (bestScore >= 50000 && playedScore < 50000 && playedScore >= -120) ||
    (bestScore - staticEvalBefore >= 275 && cpLoss >= 240 && playedScore >= -120)
  ) {
    quality = 'miss';
  } else if (cpLoss >= 340 || (playedScore <= -50000 && bestScore > -50000)) {
    quality = 'blunder';
  } else if (cpLoss >= 165) {
    quality = 'mistake';
  } else if (cpLoss >= 70) {
    quality = 'inaccuracy';
  } else if (
    cpLoss <= 20 &&
    scored.length >= 4 &&
    bestScore - secondBestScore >= 135
  ) {
    quality = 'great';
  } else if (cpLoss <= 22 || playedSanEquals(playedMove.san, bestSan)) {
    quality = 'best';
  } else {
    quality = 'good';
  }

  const meta = MOVE_QUALITY_INFO[quality];
  let summary = `${playedMove.san} — ${meta.label}!`;
  if (quality === 'brilliant') {
    summary = `${playedMove.san} (!!) — Brilliant tactical sacrifice!`;
  } else if (quality === 'great') {
    summary = `${playedMove.san} (!) — Great move, the sharpest continuation!`;
  } else if (quality === 'best') {
    summary = `${playedMove.san} (★) — Best move in this position.`;
  } else if (quality === 'miss') {
    summary = `${playedMove.san} (✕) — Missed win! Best was ${bestSan}.`;
  } else if (quality === 'blunder') {
    summary = `${playedMove.san} (??) — Blunder! Best was ${bestSan}.`;
  } else if (quality === 'mistake') {
    summary = `${playedMove.san} (?) — Mistake. Best was ${bestSan}.`;
  } else if (quality === 'inaccuracy') {
    summary = `${playedMove.san} (?!) — Inaccuracy. ${bestSan} was stronger.`;
  }

  const { blunderOrOpportunity, tacticalAdvice } = buildMoveTacticalDetails(
    prevState,
    afterPlayed,
    playedMove,
    bestEntry.move,
    bestScore,
    playedScore,
    cpLoss,
    quality
  );

  return {
    quality,
    symbol: meta.symbol,
    label: meta.label,
    cpLoss,
    bestSan,
    bestSpoken,
    bestFrom: bestEntry.move.from,
    bestTo: bestEntry.move.to,
    playedSan: playedMove.san,
    summary,
    blunderOrOpportunity,
    tacticalAdvice,
  };
}

function playedSanEquals(a: string, b: string): boolean {
  return a === b;
}

/**
 * Computes centipawn evaluation from White's perspective (+ = White better, - = Black better).
 */
export function evaluateWhiteAdvantageCp(state: ChessState): number {
  const status = getChessGameStatus(state);
  if (status === 'checkmate') {
    return state.turn === 'w' ? -100000 : 100000;
  }
  if (status === 'stalemate' || status === 'draw') {
    return 0;
  }
  const raw = quiesce(state, -Infinity, Infinity, 2);
  return state.turn === 'w' ? raw : -raw;
}

export interface SideReviewStats {
  accuracy: number;
  counts: Record<MoveQuality, number>;
  totalMoves: number;
}

export function computeMatchReviewStats(
  history: ChessMove[],
  playerColor: PieceColor
): { player: SideReviewStats; ai: SideReviewStats } {
  const weights: Record<MoveQuality, number> = {
    brilliant: 100,
    great: 100,
    best: 98,
    good: 86,
    inaccuracy: 64,
    mistake: 38,
    miss: 30,
    blunder: 10,
  };

  const makeEmpty = (): SideReviewStats => ({
    accuracy: 100,
    totalMoves: 0,
    counts: {
      brilliant: 0,
      great: 0,
      best: 0,
      good: 0,
      inaccuracy: 0,
      mistake: 0,
      miss: 0,
      blunder: 0,
    },
  });

  const player = makeEmpty();
  const ai = makeEmpty();
  let playerSum = 0;
  let aiSum = 0;

  for (const m of history) {
    const q: MoveQuality = m.quality || 'good';
    if (m.color === playerColor) {
      player.counts[q]++;
      player.totalMoves++;
      playerSum += weights[q];
    } else {
      ai.counts[q]++;
      ai.totalMoves++;
      aiSum += weights[q];
    }
  }

  player.accuracy = player.totalMoves > 0 ? Math.round(playerSum / player.totalMoves) : 100;
  ai.accuracy = ai.totalMoves > 0 ? Math.round(aiSum / ai.totalMoves) : 100;

  return { player, ai };
}

export function computeMaterialAdvantage(state: ChessState): number {
  const vals: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let wScore = 0;
  let bScore = 0;
  for (const row of state.board) {
    for (const cell of row) {
      if (!cell) continue;
      if (cell.color === 'w') wScore += vals[cell.type];
      else bScore += vals[cell.type];
    }
  }
  return wScore - bScore;
}

export interface GameMomentAnalysis {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  isPlayerMove: boolean;
  san: string;
  quality: MoveQuality;
  symbol: string;
  label: string;
  evalBeforeCp: number;
  evalAfterCp: number;
  cpLoss: number;
  motif: string;
  bestSan: string;
  betterLineMoves: ChessMove[];
  betterLineStates: ChessState[];
  betterLineText: string;
  playedLineText: string;
}

export interface PhaseAccuracyStats {
  opening: number | null;
  middlegame: number | null;
  endgame: number | null;
}

export interface PostGameEngineAnalysis {
  pgn: string;
  evalSeries: Array<{ ply: number; whiteCp: number }>;
  phaseAccuracy: PhaseAccuracyStats;
  keyMoments: GameMomentAnalysis[];
  playerBlunders: number;
  playerMistakes: number;
  playerMisses: number;
  playerInaccuracies: number;
  playerBrilliants: number;
}

function chooseBestEngineMoveFast(
  state: ChessState,
  depth = 2,
  qDepth = 1
): { move: ChessMove; scoreFromMover: number } | null {
  const legal = getLegalMoves(state);
  if (legal.length === 0) return null;

  const ordered = orderMoves(legal) as ChessMove[];
  let bestMove = ordered[0];
  let bestScore = -Infinity;
  let alpha = -Infinity;

  for (const m of ordered) {
    const next = applyMoveRaw(state, m);
    const score = -negamax(next, Math.max(0, depth - 1), -Infinity, -alpha, qDepth);
    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
    if (score > alpha) alpha = score;
  }

  return { move: bestMove, scoreFromMover: bestScore };
}

function formatVariationLine(
  startPly: number,
  startColor: PieceColor,
  moves: ChessMove[]
): string {
  if (moves.length === 0) return '';
  const parts: string[] = [];
  let color = startColor;
  let moveNum = Math.floor((startPly - 1) / 2) + 1;

  moves.forEach((m, idx) => {
    if (color === 'w') {
      parts.push(`${moveNum}. ${m.san}`);
      color = 'b';
    } else {
      if (idx === 0) {
        parts.push(`${moveNum}... ${m.san}`);
      } else {
        parts.push(m.san);
      }
      color = 'w';
      moveNum++;
    }
  });

  return parts.join(' ');
}

export function extractBestLineForPosition(
  startState: ChessState,
  preferredFirstMove?: { from: SquareCoord; to: SquareCoord } | null,
  maxPlies = 3
): { moves: ChessMove[]; states: ChessState[] } {
  const moves: ChessMove[] = [];
  const states: ChessState[] = [startState];
  let curr = startState;

  for (let step = 0; step < maxPlies; step++) {
    const legal = getLegalMoves(curr);
    if (legal.length === 0) break;

    let chosen: ChessMove | null = null;
    if (step === 0 && preferredFirstMove) {
      chosen =
        legal.find(
          (m) =>
            m.from.r === preferredFirstMove.from.r &&
            m.from.c === preferredFirstMove.from.c &&
            m.to.r === preferredFirstMove.to.r &&
            m.to.c === preferredFirstMove.to.c &&
            (!m.promotion || m.promotion === 'q')
        ) || null;
    }

    if (!chosen) {
      const fast = chooseBestEngineMoveFast(curr, step === 0 ? 2 : 1, 1);
      chosen = fast?.move ?? null;
    }
    if (!chosen) break;

    moves.push(chosen);
    curr = makeChessMove(curr, chosen);
    states.push(curr);
  }

  return { moves, states };
}

function countNonKingPieces(state: ChessState): number {
  let count = 0;
  for (const row of state.board) {
    for (const p of row) {
      if (p && p.type !== 'k' && p.type !== 'p') count++;
    }
  }
  return count;
}

function inferTacticalMotif(
  ply: number,
  prevState: ChessState,
  playedMove: ChessMove,
  bestFirstMove: ChessMove | undefined,
  evalBeforeMoverCp: number,
  evalAfterMoverCp: number
): string {
  const quality = playedMove.quality || 'good';
  if (quality === 'brilliant') return 'Tactical Sacrifice';
  if (quality === 'great') return 'Only Winning Continuation';

  const cpLoss = Math.max(0, evalBeforeMoverCp - evalAfterMoverCp);
  if (evalBeforeMoverCp >= 50000 && evalAfterMoverCp < 50000) {
    return 'Missed Forced Checkmate';
  }
  if (evalAfterMoverCp <= -50000 && evalBeforeMoverCp > -50000) {
    return 'Walked Into Checkmate';
  }
  if (bestFirstMove?.captured && !playedMove.captured && cpLoss >= 250) {
    return 'Missed Free Capture / Tactic';
  }
  if (cpLoss >= 500) {
    return 'Hung Major Material';
  }
  if (ply <= 12 && cpLoss >= 140) {
    return 'Opening Development Slip';
  }
  if (countNonKingPieces(prevState) <= 4 && cpLoss >= 150) {
    return 'Critical Endgame Error';
  }
  if (quality === 'miss') return 'Missed Tactical Advantage';
  if (quality === 'blunder') return 'Costly Tactical Blunder';
  if (quality === 'mistake') return 'Positional / Tactical Mistake';
  return 'Suboptimal Precision';
}

export function buildChessPgn(history: ChessMove[]): string {
  const pairs: string[] = [];
  for (let i = 0; i < history.length; i += 2) {
    const num = Math.floor(i / 2) + 1;
    const wSan = history[i]?.san || '';
    const bSan = history[i + 1]?.san;
    pairs.push(bSan ? `${num}. ${wSan} ${bSan}` : `${num}. ${wSan}`);
  }
  return pairs.join(' ');
}

/**
 * Generates deep post-game analysis across all played plies, extracting tactical blunders,
 * multi-ply Principal Variation (PV) better lines, and phase-by-phase accuracy.
 */
export function analyzeCompletedGame(
  timelineStates: ChessState[],
  history: ChessMove[],
  playerColor: PieceColor
): PostGameEngineAnalysis {
  const qualityWeights: Record<MoveQuality, number> = {
    brilliant: 100,
    great: 100,
    best: 98,
    good: 86,
    inaccuracy: 64,
    mistake: 38,
    miss: 30,
    blunder: 10,
  };

  const evalSeries: Array<{ ply: number; whiteCp: number }> = timelineStates.map((st, idx) => ({
    ply: idx,
    whiteCp: evaluateWhiteAdvantageCp(st),
  }));

  const phaseBuckets: Record<'opening' | 'middlegame' | 'endgame', number[]> = {
    opening: [],
    middlegame: [],
    endgame: [],
  };

  let playerBlunders = 0;
  let playerMistakes = 0;
  let playerMisses = 0;
  let playerInaccuracies = 0;
  let playerBrilliants = 0;

  const candidates: Array<{ ply: number; priority: number; cpLoss: number }> = [];

  for (let idx = 0; idx < history.length; idx++) {
    const ply = idx + 1;
    const move = history[idx];
    const q: MoveQuality = move.quality || 'good';
    const prevState = timelineStates[idx];
    const evalBeforeWhite = evalSeries[idx]?.whiteCp ?? 0;
    const evalAfterWhite = evalSeries[idx + 1]?.whiteCp ?? evalBeforeWhite;
    const sign = move.color === 'w' ? 1 : -1;
    const cpLoss = Math.max(0, Math.round((evalBeforeWhite - evalAfterWhite) * sign));

    if (move.color === playerColor) {
      if (q === 'blunder') playerBlunders++;
      else if (q === 'mistake') playerMistakes++;
      else if (q === 'miss') playerMisses++;
      else if (q === 'inaccuracy') playerInaccuracies++;
      else if (q === 'brilliant') playerBrilliants++;

      const nonKings = prevState ? countNonKingPieces(prevState) : 8;
      if (ply <= 12) phaseBuckets.opening.push(qualityWeights[q]);
      else if (nonKings <= 4) phaseBuckets.endgame.push(qualityWeights[q]);
      else phaseBuckets.middlegame.push(qualityWeights[q]);
    }

    const isCritical =
      q === 'blunder' ||
      q === 'miss' ||
      q === 'mistake' ||
      q === 'brilliant' ||
      (q === 'inaccuracy' && cpLoss >= 95);

    if (isCritical) {
      let priority = cpLoss;
      if (move.color === playerColor) priority += 220;
      if (q === 'blunder') priority += 400;
      else if (q === 'miss') priority += 320;
      else if (q === 'mistake') priority += 200;
      else if (q === 'brilliant') priority += 240;
      candidates.push({ ply, priority, cpLoss });
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);
  const selectedPlies = candidates.slice(0, 6).sort((a, b) => a.ply - b.ply);

  const keyMoments: GameMomentAnalysis[] = selectedPlies.map(({ ply }) => {
    const idx = ply - 1;
    const move = history[idx];
    const q: MoveQuality = move.quality || 'good';
    const meta = MOVE_QUALITY_INFO[q];
    const prevState = timelineStates[idx];
    const evalBeforeWhite = evalSeries[idx]?.whiteCp ?? 0;
    const evalAfterWhite = evalSeries[idx + 1]?.whiteCp ?? evalBeforeWhite;
    const sign = move.color === 'w' ? 1 : -1;
    const beforeMover = evalBeforeWhite * sign;
    const afterMover = evalAfterWhite * sign;
    const cpLoss = Math.max(0, Math.round(beforeMover - afterMover));

    const preferredBest =
      move.bestFrom && move.bestTo
        ? { from: move.bestFrom, to: move.bestTo }
        : null;
    const pv = prevState
      ? extractBestLineForPosition(prevState, preferredBest, 3)
      : { moves: [], states: [] };

    const bestFirst = pv.moves[0];
    const bestSan = move.bestSan || bestFirst?.san || move.san;
    const betterLineText = formatVariationLine(ply, move.color, pv.moves);
    const playedSlice = history.slice(idx, Math.min(history.length, idx + 3));
    const playedLineText = formatVariationLine(ply, move.color, playedSlice);

    const motif = prevState
      ? inferTacticalMotif(ply, prevState, move, bestFirst, beforeMover, afterMover)
      : meta.label;

    return {
      ply,
      moveNumber: Math.floor(idx / 2) + 1,
      color: move.color,
      isPlayerMove: move.color === playerColor,
      san: move.san,
      quality: q,
      symbol: move.qualitySymbol || meta.symbol,
      label: meta.label,
      evalBeforeCp: evalBeforeWhite,
      evalAfterCp: evalAfterWhite,
      cpLoss,
      motif,
      bestSan,
      betterLineMoves: pv.moves,
      betterLineStates: pv.states,
      betterLineText,
      playedLineText,
    };
  });

  const avgOrNull = (arr: number[]): number | null =>
    arr.length > 0 ? Math.round(arr.reduce((s, v) => s + v, 0) / arr.length) : null;

  return {
    pgn: buildChessPgn(history),
    evalSeries,
    phaseAccuracy: {
      opening: avgOrNull(phaseBuckets.opening),
      middlegame: avgOrNull(phaseBuckets.middlegame),
      endgame: avgOrNull(phaseBuckets.endgame),
    },
    keyMoments,
    playerBlunders,
    playerMistakes,
    playerMisses,
    playerInaccuracies,
    playerBrilliants,
  };
}

// ============================================================================
// Dynamic Elo Rating System (Myraa per Skill Tier + Player Elo)
// ============================================================================

export const BASE_MYRAA_ELO: Record<CanonicalChessDifficulty, number> = {
  beginner: 800,
  intermediate: 1200,
  advanced: 1600,
  expert: 2000,
};

export const INITIAL_PLAYER_ELO = 1200;

const ELO_STORAGE_KEY = 'myraa_chess_elo_v1';

export interface DifficultyEloRecord {
  wins: number;
  losses: number;
  draws: number;
}

export interface EloMatchDelta {
  difficulty: CanonicalChessDifficulty;
  aiDelta: number;
  playerDelta: number;
  aiNewElo: number;
  playerNewElo: number;
  outcome: 'ai_win' | 'player_win' | 'draw';
}

export interface MyraaEloState {
  ratings: Record<CanonicalChessDifficulty, number>;
  playerElo: number;
  stats: Record<CanonicalChessDifficulty, DifficultyEloRecord>;
  lastMatch: EloMatchDelta | null;
}

export function createDefaultEloState(): MyraaEloState {
  return {
    ratings: { ...BASE_MYRAA_ELO },
    playerElo: INITIAL_PLAYER_ELO,
    stats: {
      beginner: { wins: 0, losses: 0, draws: 0 },
      intermediate: { wins: 0, losses: 0, draws: 0 },
      advanced: { wins: 0, losses: 0, draws: 0 },
      expert: { wins: 0, losses: 0, draws: 0 },
    },
    lastMatch: null,
  };
}

export function loadMyraaEloState(): MyraaEloState {
  const def = createDefaultEloState();
  if (typeof window === 'undefined') return def;
  try {
    const raw = window.localStorage.getItem(ELO_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    const clampElo = (val: unknown, fallback: number) =>
      typeof val === 'number' && Number.isFinite(val)
        ? Math.max(400, Math.min(2900, Math.round(val)))
        : fallback;

    const sanitizeStats = (
      s: any
    ): DifficultyEloRecord => ({
      wins: typeof s?.wins === 'number' && s.wins >= 0 ? Math.floor(s.wins) : 0,
      losses: typeof s?.losses === 'number' && s.losses >= 0 ? Math.floor(s.losses) : 0,
      draws: typeof s?.draws === 'number' && s.draws >= 0 ? Math.floor(s.draws) : 0,
    });

    return {
      ratings: {
        beginner: clampElo(parsed?.ratings?.beginner, def.ratings.beginner),
        intermediate: clampElo(parsed?.ratings?.intermediate, def.ratings.intermediate),
        advanced: clampElo(parsed?.ratings?.advanced, def.ratings.advanced),
        expert: clampElo(parsed?.ratings?.expert, def.ratings.expert),
      },
      playerElo: clampElo(parsed?.playerElo, def.playerElo),
      stats: {
        beginner: sanitizeStats(parsed?.stats?.beginner),
        intermediate: sanitizeStats(parsed?.stats?.intermediate),
        advanced: sanitizeStats(parsed?.stats?.advanced),
        expert: sanitizeStats(parsed?.stats?.expert),
      },
      lastMatch: parsed?.lastMatch || null,
    };
  } catch {
    return def;
  }
}

export function saveMyraaEloState(state: MyraaEloState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ELO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

/**
 * Updates Myraa's difficulty-specific Elo and the player's Elo using standard Chess Elo math.
 */
export function applyChessMatchEloUpdate(
  current: MyraaEloState,
  difficulty: CanonicalChessDifficulty,
  outcome: 'ai_win' | 'player_win' | 'draw'
): MyraaEloState {
  const aiElo = current.ratings[difficulty] ?? BASE_MYRAA_ELO[difficulty];
  const playerElo = current.playerElo ?? INITIAL_PLAYER_ELO;

  const expectedAi = 1 / (1 + Math.pow(10, (playerElo - aiElo) / 400));
  const actualAi = outcome === 'ai_win' ? 1 : outcome === 'draw' ? 0.5 : 0;

  const kFactor =
    difficulty === 'expert'
      ? 36
      : difficulty === 'advanced'
      ? 32
      : difficulty === 'intermediate'
      ? 30
      : 28;

  let aiDelta = Math.round(kFactor * (actualAi - expectedAi));
  // Guarantee a minimum 1-point movement for decisive results
  if (outcome === 'ai_win' && aiDelta < 1) aiDelta = 1;
  if (outcome === 'player_win' && aiDelta > -1) aiDelta = -1;

  const playerDelta = -aiDelta;
  const aiNewElo = Math.max(400, Math.min(2900, aiElo + aiDelta));
  const playerNewElo = Math.max(400, Math.min(2900, playerElo + playerDelta));

  const prevStats = current.stats[difficulty] || { wins: 0, losses: 0, draws: 0 };
  const updatedStats: DifficultyEloRecord = {
    wins: prevStats.wins + (outcome === 'ai_win' ? 1 : 0),
    losses: prevStats.losses + (outcome === 'player_win' ? 1 : 0),
    draws: prevStats.draws + (outcome === 'draw' ? 1 : 0),
  };

  return {
    ratings: {
      ...current.ratings,
      [difficulty]: aiNewElo,
    },
    playerElo: playerNewElo,
    stats: {
      ...current.stats,
      [difficulty]: updatedStats,
    },
    lastMatch: {
      difficulty,
      aiDelta,
      playerDelta,
      aiNewElo,
      playerNewElo,
      outcome,
    },
  };
}


