import assert from 'node:assert/strict';
import test from 'node:test';
import { ghostKey, GhostRecorder, loadGhost, sampleGhost } from '../webapp/src/games/kartroyale/ghostLap.mjs';

test('new handling has a separate lap, keeps old PB and reloads a new replay', () => {
  const track = { id: 'hump-ramp', width: 10, points: [{ x: 0, z: 0 }, { x: 0, z: 80 }] };
  const key = ghostKey(track, 'apex');
  assert.match(key, /\.handling3\./);
  const oldKey = key.replace('.handling3.', '.handling2.');
  const oldPB = JSON.stringify({
    version: 1, time: 4, sectors: [1, 1, 1, 1], samples: [[0, 0, 0, 0, 0], [4, 0, 80, 0, 0]]
  });
  const saves = new Map([[oldKey, oldPB]]);
  const storage = { getItem: k => saves.get(k), setItem: (k, v) => saves.set(k, v) };
  const record = new GhostRecorder(storage, key);
  assert.equal(record.best, null);
  const racer = { lap: 1, lapStartedAt: 0, x: 0, z: 0, yaw: 0, groundY: 0.1 };
  record.update(racer, 0);
  record.update({ ...racer, z: 30, jumpHeight: 1 }, 2);
  record.update({
    ...racer, lap: 2, lapStartedAt: 5, z: 80,
    telemetry: { lastLap: { valid: true, time: 5, sectors: [1, 1, 1, 2] } }
  }, 5);
  const ghost = loadGhost(storage, key);
  assert.equal(ghost.time, 5);
  assert.equal(sampleGhost(ghost, 2).y, 1.1);
  assert.equal(saves.get(oldKey), oldPB);
});
