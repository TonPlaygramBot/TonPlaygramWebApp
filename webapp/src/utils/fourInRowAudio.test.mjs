import test from 'node:test';
import assert from 'node:assert/strict';
import { runFourInRowAudio } from './fourInRowAudio.mjs';

test('unlocks and reuses audio synchronously from the player turn', () => {
  let launches = 0, resumes = 0, effects = 0;
  class Context {
    constructor() { launches += 1; this.state = 'suspended'; }
    resume() { resumes += 1; this.state = 'running'; return Promise.resolve(); }
  }
  const runtime = { AudioContext: Context };
  const ref = { current: null };
  assert.equal(runFourInRowAudio(ref, undefined, { runtime }), true);
  assert.equal(resumes, 1);
  assert.equal(runFourInRowAudio(ref, () => { effects += 1; }, { runtime }), true);
  assert.equal(launches, 1);
  assert.equal(effects, 1);
});

test('missing or denied sound hardware does not fail gameplay callbacks', async () => {
  assert.equal(runFourInRowAudio({ current: null }, undefined, { runtime: {} }), false);
  class Denied { constructor() { throw new Error('Audio unavailable'); } }
  assert.equal(runFourInRowAudio({ current: null }, undefined, { runtime: { AudioContext: Denied } }), false);
  const suspended = { current: { state: 'suspended', resume: () => Promise.reject(new Error('Gesture required')) } };
  assert.equal(runFourInRowAudio(suspended, () => { throw new Error('node setup failed'); }), false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(runFourInRowAudio({ current: null }, undefined, { runtime: { AudioContext: Denied }, allowCreate: false }), false);
});
