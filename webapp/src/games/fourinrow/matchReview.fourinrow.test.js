import { describe, expect, it } from 'vitest';
import { cloneBoard, createBoard } from '../../utils/fourInRowGame.js';
import { explainPosition, recordPosition, trialDrop } from './matchReview.js';

function game(columns) {
  const frames = recordPosition([], createBoard(6, 7));
  columns.forEach((col, index) => frames.push(trialDrop(frames.at(-1), col, index % 2 ? 'ai' : 'player')));
  return frames;
}
function review(columns) {
  const frames = game(columns);
  return explainPosition(frames.at(-1), frames.at(-2));
}

describe('post-match review', () => {
  it.each([[6, 7], [7, 8]])('records exact accepted drops on %ix%i and never invents missing moves', (rows, cols) => {
    const board = createBoard(rows, cols);
    let frames = recordPosition([], board);
    board[rows - 1][cols - 1] = 'ai';
    frames = recordPosition(frames, board);
    expect(frames).toHaveLength(2);
    expect(frames[0].board[rows - 1][cols - 1]).toBeNull();
    expect(frames[1].move).toEqual({ col: cols - 1, row: rows - 1, chip: 'ai' });
    expect(recordPosition(frames, cloneBoard(board))).toBe(frames);
    board[rows - 1][2] = 'player';
    board[rows - 1][1] = 'ai';
    const resumed = recordPosition(frames, board);
    expect(resumed).toEqual([{ board, move: null, number: 3 }]);
    expect(recordPosition(frames, createBoard(6, 7))).toHaveLength(1);
  });
  it('distinguishes a legal block, double threat, missed win and winning reply', () => {
    expect(review([0, 5, 1, 5, 2, 3]).title).toBe('Win blocked');
    expect(review([1, 6, 2, 6, 3]).title).toBe('Double threat');
    expect(review([0, 5, 1, 5, 2, 4])).toMatchObject({ title: 'Winning reply', targets: [[5, 3]] });
    expect(review([1, 6, 2, 6, 3, 1])).toMatchObject({
      note: 'Red can win next in columns 1 or 5.', targets: [[5, 0], [5, 4]]
    });
    expect(review([0, 5, 1, 5, 2, 4, 6]).title).toBe('Missed win');
    expect(review([0, 5, 1, 5, 2, 4, 3])).toMatchObject({ title: 'Four connected', terminal: true });
  });
  it('keeps gravity, draw and terminal rules in alternative lines without changing the match', () => {
    const frames = game([0, 5, 1, 5, 2, 4, 3]);
    const end = frames.at(-1);
    const before = cloneBoard(end.board);
    expect(trialDrop(end, 0, 'ai')).toBeNull();
    const branch = trialDrop(frames.at(-2), 6, 'player');
    expect(branch.board[5][3]).toBeNull();
    expect(end.board).toEqual(before);
    expect(trialDrop(game([0, 0, 0, 0, 0, 0]).at(-1), 0, 'player')).toBeNull();
    const board = createBoard(6, 7).map((row, r) => row.map((_, c) => (Math.floor(c / 2) + r) % 2 ? 'ai' : 'player'));
    board[0][0] = null;
    const [almost] = recordPosition([], board);
    expect(explainPosition(trialDrop(almost, 0, 'player'), almost)).toMatchObject({ title: 'Draw', terminal: true });
  });
});
