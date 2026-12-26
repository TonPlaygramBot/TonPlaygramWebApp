import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { resolvePoolRoyalReleasePower } from '../webapp/src/pages/Games/poolRoyaleShotState.js';

const source = fs.readFileSync(new URL('../webapp/src/pages/Games/SnookerRoyal.jsx', import.meta.url), 'utf8');
// Exercise the actual commit/validation path. Replace only the accepted
// stroke, which normally starts the WebGL animation and table simulation.
const start = source.indexOf('let pendingAddress = null;');
const end = source.indexOf('if (aiOpponentEnabled && currentHud?.turn === 1)', start);
assert.ok(start > 0 && end > start);
const script = new vm.Script(source.slice(start, end) + `
  hits.push([clampedPower, ...aimDirRef.current.toArray(), spinRequestRef.current.x]);
  return true;
}; ({fire, processAddress});`);

function table(turn) {
  const seat = turn === 0 ? 'A' : 'B';
  const c = {
    performance, resolvePoolRoyalReleasePower,
    table: { userData: {} }, disposed: false,
    cue: { active: true, pos: new THREE.Vector2(3, 4) }, BALL_R: 1,
    balls: [], ballsRef: { current: [] }, allStopped: () => true,
    powerRef: { current: .6 }, aimDirRef: { current: new THREE.Vector2(0, -1) },
    spinRequestRef: { current: { x: .1, y: 0 } },
    cueAnimating: false, shotImpactPending: false, shootingRef: { current: false },
    replayPlaybackRef: { current: null }, frameRef: { current: { activePlayer: seat } },
    hudRef: { current: { turn } }, humanPlayers: { enabled: { current: true } },
    livePlayers: {
      players: [{ seat: 'A' }, { seat: 'B' }], readyToShoot: false,
      extendAddress: q => { q.deadline = Infinity; }
    },
    solveCue: () => ({ blocked: false }), resolveUserCueLift() {}, applyLegalSpin() {},
    clearInterval() {}, timerRef: {}, sliderInstanceRef: { current: { lock() {} } },
    applySliderLock() {}, setTurnCycle() {}, hits: [], retries: 0, aiShoot: { current: () => c.retries++ }
  };
  const { fire, processAddress } = script.runInNewContext(c);
  const ready = () => {
    c.livePlayers.readyToShoot = true;
    c.livePlayers.players[turn].state = 'dragging';
    processAddress();
    processAddress();
  };
  return { c, release: () => fire(turn ? null : .6), processAddress, ready };
}

for (const turn of [0, 1]) {
  test(`Snooker seat ${turn} keeps the shot until the owner is ready and fires once`, () => {
    const { c, release, processAddress, ready } = table(turn);
    assert.equal(release(), true);
    assert.equal(release(), false);
    c.powerRef.current = 0;
    c.spinRequestRef.current.x = -.2;
    c.aimDirRef.current.set(1, 0);
    processAddress();
    assert.equal(c.hits.length, 0);
    ready();
    assert.equal(c.hits.length, 1);
    assert.deepEqual([...c.hits[0]], [.6, 0, -1, .1]);
  });

  test(`Snooker seat ${turn} cancels invalid visits, replays, ball changes and blocked shots`, () => {
    for (const change of [
      c => { c.hudRef.current.turn = 1 - turn; },
      c => { c.cue.pos.x += .2; },
      c => { c.replayPlaybackRef.current = {}; },
      c => { c.solveCue = () => ({ blocked: true }); },
      c => { c.disposed = true; }
    ]) {
      const { c, release, ready } = table(turn);
      assert.equal(release(), true);
      change(c);
      ready();
      assert.equal(c.retries, turn === 1 && c.replayPlaybackRef.current ? 1 : 0);
      assert.equal(c.hits.length, 0);
    }
  });
}
test('Snooker without visible actors keeps the immediate release path', () => {
  const { c, release } = table(0);
  c.livePlayers.players = undefined;
  assert.equal(release(), true);
  assert.equal(c.hits.length, 1);
});
