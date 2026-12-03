import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const games = [
  ['AirHockeyLobby.jsx', 'matchmakingCleanupRef'],
  ['FourInRowRoyalLobby.jsx', 'cleanupRef'],
  ['LudoBattleRoyalLobby.jsx', 'cleanupRef'],
  ['MurlanRoyaleLobby.jsx', 'matchmakingCleanupRef'],
  ['TableTennisRoyalLobby.jsx', 'cleanup'],
  ['TennisRoyalLobby.jsx', 'cleanup']
];

const source = (file) => fs.readFileSync(new URL(
  '../webapp/src/pages/Games/' + file, import.meta.url
), 'utf8');

for (const [game, ref] of games) {
  test(game + ' stores the cancellation callback, not its setter wrapper', () => {
    const registration = source(game).match(/setCleanup:\s*(\(\w+\)\s*=>\s*\{[^{}]*\})/u);
    assert.ok(registration, 'Lobby is missing its cleanup registration');
    const cleanupRef = { current: null };
    const register = new Function(ref, 'return ' + registration[1])(cleanupRef);
    let cancellations = 0;
    register(() => () => { cancellations++; });
    const options = { keepError: true };
    assert.equal(cancellations, 0, 'Queue was cancelled on registration');
    cleanupRef.current(options);
    assert.equal(cancellations, 1, 'Leaving the lobby did not cancel the queue');
  });
}

test('Snake cancels the shared queue and clears its own seat state', async () => {
  const registration = source('snakeOnlineFlow.js').match(
    /const setCleanup = ([\s\S]*?);\s*state\.setIsSearching\(true\)/u
  );
  assert.ok(registration);
  const refs = { cleanupRef: { current: null }, pendingTableRef: { current: 'snake-4-current' } };
  const state = {
    setIsSearching: (v) => { state.searching = v; },
    setConfirmed: (v) => { state.confirmed = v; },
    setJoinedTableId: (v) => { state.joined = v; },
    setJoinedCapacity: (v) => { state.capacity = v; }
  };
  const register = new Function('refs', 'state', 'return ' + registration[1])(refs, state);
  const options = [];
  register(() => (value) => options.push(value));
  assert.deepEqual(options, []);
  await refs.cleanupRef.current({ keepError: true });
  assert.deepEqual(options, [{ keepError: true }]);
  assert.equal(refs.pendingTableRef.current, '');
  assert.deepEqual([state.searching, state.confirmed, state.joined, state.capacity], [false, false, null, null]);
});
