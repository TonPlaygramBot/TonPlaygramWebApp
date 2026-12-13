import {
  applyMove,
  cloneBoard,
  generateMoves,
  getBoardState,
  getGameOutcome,
  parseFEN
} from './chessRules.mjs';

// Original training positions and reconstructions of classic patterns. The
// coordinate is for the hint only. The shared rules decide every solution.
export const TACTICS = [
  {
    id: 'school',
    name: 'The open diagonal',
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    moves: 1,
    hint: 'h5f7',
    clue: 'Follow the bishop on c4. Which pawn does it attack?',
    lesson:
      'The bishop on c4 protects the queen on f7. The king cannot take her or step away.'
  },
  {
    id: 'rank',
    name: 'The back rank',
    fen: '4r1k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1',
    moves: 1,
    hint: 'e8e1',
    clue: 'Three pawns have shut the white king in. Look down the open file.',
    lesson:
      'The rook controls the entire first rank. White’s own pawns seal all three exits.'
  },
  {
    id: 'corner',
    name: 'A crowded corner',
    fen: '6k1/8/8/8/8/3n4/6PP/6RK b - - 0 1',
    moves: 1,
    hint: 'd3f2',
    clue: 'A knight can jump over the white pawns.',
    lesson:
      'Smothered mate. The king has no room, and a knight’s check cannot be blocked.'
  },
  {
    id: 'castle',
    name: 'Two pieces, one turn',
    fen: '8/8/5N2/5N2/8/2N2k2/8/4K2R w K - 0 1',
    moves: 1,
    hint: 'e1g1',
    clue: 'White still has the right to castle. Move the king two squares.',
    lesson:
      'Castling brings the rook to f1 and the king to g1. That covers the last escape on g2.'
  },
  {
    id: 'passant',
    name: 'A fleeting chance',
    fen: '8/8/7k/8/r2Pp2K/8/4nn2/8 b - d3 0 1',
    moves: 1,
    hint: 'e4d3',
    setup: 'White just played d2–d4. Find the checkmate.',
    clue: 'Clear both pawns from the fourth rank with a single capture.',
    lesson:
      'En passant removes both obstructions. The rook on a4 now gives check across the rank.'
  },
  {
    id: 'promote',
    name: 'Choose a crown',
    fen: '7b/5Ppk/8/7K/8/1B6/8/8 w - - 0 1',
    moves: 1,
    hint: 'f7f8N',
    clue: 'A queen cannot check h7 from f8. Think about the shape of a knight’s move.',
    lesson: 'A knight on f8 gives check while the bishop on b3 now controls g8.'
  },
  {
    id: 'king',
    name: 'Shoulder to shoulder',
    fen: '7k/8/5K2/8/8/8/8/6R1 w - - 0 1',
    moves: 2,
    hint: 'f6f7',
    clue: 'Leave the rook guarding the g-file. Bring the white king closer.',
    lesson:
      'The king protects g8, g7 and g6. The rook can safely finish along the h-file.'
  },
  {
    id: 'quiet',
    name: 'The waiting move',
    fen: '6r1/8/8/8/8/6k1/8/6K1 b - - 0 1',
    moves: 2,
    hint: 'g8f8',
    clue: 'Cover f1 from a distance and leave just one square for White.',
    lesson:
      'The rook forces White into the corner. Black’s king controls the second rank.'
  },
  {
    id: 'box',
    name: 'Closing the box',
    fen: '6k1/8/8/8/8/4q2n/6PP/5R1K b - - 0 1',
    moves: 2,
    hint: 'e3g1',
    clue: 'Entice the rook to g1. Your knight already protects that square.',
    lesson:
      'The queen sacrifice pulls White’s rook next to the king. The knight completes the smothered mate.'
  },
  {
    id: 'entry',
    name: 'Three ways home',
    fen: '6k1/5ppp/8/2b5/7q/8/5PPP/6K1 b - - 0 1',
    moves: 2,
    hint: 'h4f2',
    clue: 'The bishop on c5 can support a queen check on f2.',
    lesson: 'Once the king reaches h1, the queen can finish from e1, f1 or g1.'
  },
  {
    id: 'bishops',
    name: 'Crossed diagonals',
    fen: '2kr4/pp1n1ppp/2p5/8/5B2/2Q5/4BPPP/6K1 w - - 0 1',
    moves: 2,
    hint: 'c3c6',
    clue: 'Force the b7 pawn off the light diagonal. The other bishop already covers b8.',
    lesson:
      'Boden’s mate. The two bishops cross the escape routes left by Black’s rook and knight.'
  },
  {
    id: 'legal',
    name: 'The missing queen',
    fen: 'r2qkbnr/ppp2ppp/2np4/4N3/2B1P3/2N4P/PPPP1PP1/R1BbK2R w KQkq - 0 6',
    moves: 2,
    hint: 'c4f7',
    setup:
      'Black took your queen on d1. Find a stronger reply than recapturing.',
    clue: 'Check with the bishop on c4. The knight on e5 protects f7.',
    lesson:
      'Légal’s mate. The bishop draws the king to e7, where the second knight finishes the game.'
  }
];

export const square = (r, c) => 'abcdefgh'[c] + (8 - r);
export const moveKey = (m) =>
  square(m.fromR, m.fromC) + square(m.toR, m.toC) + (m.promotion || '');
export const labelMove = (m) =>
  square(m.fromR, m.fromC) +
  (m.captured ? '×' : '–') +
  square(m.toR, m.toC) +
  (m.promotion ? '=' + m.promotion : '');
export const legal = (board) =>
  generateMoves(board, getBoardState(board).turnWhite);

function advance(board, move) {
  const copy = cloneBoard(board);
  applyMove(copy, move.fromR, move.fromC, move.toR, move.toC, move.promotion);
  return copy;
}

function outcome(board) {
  return getGameOutcome(board, getBoardState(board).turnWhite);
}

function matingMove(board) {
  return legal(board).find((m) => outcome(advance(board, m)).winner);
}

export function startTactic(puzzle) {
  return {
    board: parseFEN(puzzle.fen),
    remaining: puzzle.moves,
    phase: 'play',
    line: [],
    hint: puzzle.hint
  };
}

// A two-move solution must mate against every defence. Stop on the first
// refutation and retain its actual legal move for feedback. All included
// winning first moves have exactly one legal reply.
export function tryTactic(state, key) {
  if (state.phase !== 'play') return state;
  const move = legal(state.board).find((m) => moveKey(m) === key);
  if (!move) return state;
  const board = advance(state.board, move);
  const next = {
    board,
    line: [...state.line, move],
    remaining: state.remaining - 1
  };
  const result = outcome(board);
  if (result.winner) return { ...next, phase: 'won' };
  if (result.draw)
    return { ...next, phase: 'retry', draw: result.draw, previous: state };
  let forced;
  for (const reply of legal(board)) {
    const position = advance(board, reply);
    const mate =
      next.remaining && !outcome(position).draw && matingMove(position);
    if (!mate) return { ...next, phase: 'retry', reply, previous: state };
    if (!forced)
      forced = {
        phase: 'play',
        board: position,
        line: [...next.line, reply],
        remaining: 1,
        hint: moveKey(mate)
      };
  }
  return { ...next, phase: 'reply', continuation: forced };
}

const KEY = 'chessBattleRoyal.tactics.v1';
export function readBadges() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY));
    return Object.fromEntries(
      TACTICS.filter(({ id }) => [1, 2].includes(saved?.[id])).map(({ id }) => [
        id,
        saved[id]
      ])
    );
  } catch {
    return {};
  }
}

export function awardBadge(badges, id, clean) {
  const next = { ...badges, [id]: clean || badges[id] === 2 ? 2 : 1 };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* Private webviews can still play the full session. */
  }
  return next;
}
