import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const lobby = readFileSync(new URL('../webapp/src/pages/Games/ChessBattleRoyalLobby.jsx', import.meta.url), 'utf8');
test('Chess lobby omits Tactics card and unused modal state while preserving existing queues and controls', () => {
  assert.doesNotMatch(lobby, /TacticsBoard|setTactics|\btactics\b/i);
  assert.match(lobby, /label:\s*'Vs AI'/);
  assert.match(lobby, /label:\s*'Online'/);
  assert.match(lobby, /label:\s*'Quick Match'/);
  assert.match(lobby, /label:\s*'Private Code'/);
  assert.match(lobby, /onClick=\{startGame\}/);
  assert.match(lobby, /Play vs AI/);
  assert.match(lobby, /Find Online Match/);
});
