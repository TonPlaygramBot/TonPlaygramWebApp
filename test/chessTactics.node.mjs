import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TACTICS,
  legal,
  moveKey,
  startTactic,
  tryTactic
} from '../webapp/src/games/chess/tactics.mjs';
import {
  boardToFEN,
  getBoardState,
  getGameOutcome,
  isPlayerInCheck
} from '../webapp/src/games/chess/chessRules.mjs';

test('twelve valid positions each have one winning first move and use the match engine for every finish', () => {
  assert.equal(new Set(TACTICS.map((p) => p.id)).size, 12);
  for (const puzzle of TACTICS) {
    const start = startTactic(puzzle);
    const board = start.board;
    for (const white of [false, true]) {
      assert.equal(
        board.flat().filter((p) => p?.t === 'K' && p.w === white).length,
        1
      );
    }
    assert.equal(
      isPlayerInCheck(board, !getBoardState(board).turnWhite),
      false,
      puzzle.name
    );
    const moves = legal(board).map(moveKey);
    const wins = [];
    for (const key of moves) {
      const attempt = tryTactic(start, key);
      if (attempt.phase === 'retry') {
        assert.equal(attempt.previous, start);
        if (!attempt.draw) {
          assert.ok(
            legal(attempt.board).some(
              (m) => moveKey(m) === moveKey(attempt.reply)
            )
          );
        }
        continue;
      }
      wins.push(key);
      assert.equal(attempt.phase, puzzle.moves === 2 ? 'reply' : 'won');
      let result = attempt;
      if (attempt.phase === 'reply') {
        assert.equal(legal(attempt.board).length, 1);
        assert.equal(tryTactic(attempt, 'a1a2'), attempt);
        const reply = attempt.continuation;
        assert.equal(reply.remaining, 1);
        result = tryTactic(reply, reply.hint);
      }
      assert.equal(result.phase, 'won');
      assert.equal(tryTactic(result, puzzle.hint), result);
      const side = getBoardState(result.board).turnWhite;
      assert.equal(
        getGameOutcome(result.board, side).winner,
        side ? 'black' : 'white'
      );
    }
    assert.deepEqual(wins, [puzzle.hint], puzzle.name);
    assert.equal(boardToFEN(board), puzzle.fen, puzzle.name);
  }
});

test('special moves need full rights and promotion choice, illegal moves have no effect', () => {
  function start(id) {
    return startTactic(TACTICS.find((p) => p.id === id));
  }
  const castle = start('castle');
  assert.equal(tryTactic(castle, 'e1g1').board[7][5].t, 'R');
  const ep = start('passant');
  assert.equal(tryTactic(ep, 'e4d3').board[4][3], null);
  const promo = start('promote');
  assert.equal(tryTactic(promo, 'f7f8'), promo);
  assert.equal(tryTactic(promo, 'f7f8Q').phase, 'retry');
  assert.equal(tryTactic(promo, 'f7f8N').phase, 'won');
  assert.equal(tryTactic(promo, 'h7h6'), promo);
});

test('all three legal checkmates score after the same forced reply', () => {
  const initial = startTactic(TACTICS.find((p) => p.id === 'entry'));
  const turn = tryTactic(initial, 'h4f2').continuation;
  assert.equal(turn.line.map(moveKey).join(' '), 'h4f2 g1h1');
  for (const file of 'efg')
    assert.equal(tryTactic(turn, 'f2' + file + '1').phase, 'won');
  assert.equal(tryTactic(turn, 'f2e3').previous, turn);
});
