import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

for (const game of ['PoolRoyale', 'SnookerRoyal']) {
  const source = readFileSync(new URL('../webapp/src/pages/Games/' + game + '.jsx', import.meta.url), 'utf8');
  const start = source.indexOf('aiShoot.current = () => {');
  const beforePlanning = source.indexOf('let currentHud = hudRef.current;', start);
  assert.ok(start !== -1 && beforePlanning > start);
  const visit = new vm.Script(source.slice(start, beforePlanning) + 'planned++; };');

  test(game + ' waits through stationary replay frames, including a replay that begins during preview', () => {
    for (const invalid of ['none', 'turn', 'over', 'exit']) {
      const timers = new Map();
      let serial = 0;
      const c = {
        aiShoot: {}, aiOpponentEnabled: true, disposed: false, planned: 0,
        frameRef: { current: {} }, hudRef: { current: { turn: 1 } },
        aiRetryTimeoutRef: { current: null }, replayPlaybackRef: { current: {} },
        balls: [], ballsRef: { current: [] }, allStopped: () => true,
        window: { setTimeout(fn) { timers.set(++serial, fn); return serial; } },
        clearTimeout: id => timers.delete(id)
      };
      visit.runInNewContext(c);
      const retry = () => {
        assert.equal(timers.size, 1);
        const [id, fn] = timers.entries().next().value;
        timers.delete(id);
        fn();
      };
      c.aiShoot.current();
      retry();
      const release = source.indexOf('const fire = (committedPowerOverride');
      const gate = source.indexOf('aiShoot.current();', release);
      assert.ok(release > 0 && gate > release);
      const until = source.indexOf('}', gate);
      vm.runInNewContext(source.slice(release, until + 1) + '}; fire();', c);
      assert.equal(c.planned, 0);
      c.replayPlaybackRef.current = null;
      if (invalid === 'turn') c.hudRef.current.turn = 0;
      if (invalid === 'exit') c.disposed = true;
      if (invalid === 'over') c.hudRef.current.over = true;
      retry();
      assert.equal(c.planned, invalid === 'none' ? 1 : 0);
      assert.equal(timers.size, 0);
    }
  });
}
