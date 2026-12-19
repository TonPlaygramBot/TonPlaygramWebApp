import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const arena = readFileSync(new URL('../webapp/public/domino-royal-game.js', import.meta.url), 'utf8');
const section = (start, end) => arena.slice(arena.indexOf(start), arena.indexOf(end));
function fixture() {
  const sources = [];
  const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const source = () => {
    const s = { frequency: param, playbackRate: { value: 1 }, start(...args) { this.startArgs = args; }, stop(...args) { if (!args.length) this.stopped = true; },
      connect(target) { return target; }, addEventListener(event, cb) { assert.equal(event, 'ended'); this.end = cb; } };
    sources.push(s);
    return s;
  };
  const ctx = { currentTime: 1, destination: {}, createBufferSource: source, createOscillator: source,
    createGain: () => ({ gain: { ...param }, connect() {} }) };
  const code = section('let audioCtx = null;', 'function ensureAudioContext') +
    section('function playBuffer(', 'const KNOCK_SFX_URL') +
    section('const SFX = {', '/* ---------- Renderer / Scene ---------- */') +
    section('function setFeedbackSettings(', 'function formatSeatName(');
  const sandbox = { ensureAudioContext: () => ctx, feedbackSettings: { sound: true },
    document: { hidden: false }, recordedKnock: { duration: 1.464 }, sfxBuffers: { placeFallback: { duration: .36 } },
    getSoundGainMultiplier: () => sandbox.feedbackSettings.sound ? 1 : 0,
    normalizeFeedbackSettings: (x) => { sandbox.feedbackSettings = x; return x; }, persistFeedbackSettings() {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return { run: (code) => vm.runInContext(code, sandbox), sources };
}
test('mute cancels gameplay sounds already started or scheduled', () => {
  const { run, sources } = fixture();
  run("playBuffer({}); playGlide({}); playChimeSequence([{time:0, freq:300},{time:0.34,freq:500}]);");
  assert.equal(sources.length, 4);
  run("setFeedbackSettings({sound:false}, {refreshUi:false});");
  assert.ok(sources.every((source) => source.stopped));
  run("playBuffer({}); playGlide({}); playChimeSequence([{time:0, freq:300}]);");
  assert.equal(sources.length, 4);
  run("setFeedbackSettings({sound:true}, {refreshUi:false}); playBuffer({});");
  assert.equal(sources.length, 5);
  assert.equal(sources[4].stopped, undefined);
});
test('ended gameplay sounds are removed before muting', () => {
  const { run, sources } = fixture();
  run('playBuffer({}); playBuffer({});');
  sources[0].end();
  run('setFeedbackSettings({sound:false}, {refreshUi:false});');
  assert.equal(sources[0].stopped, undefined);
  assert.equal(sources[1].stopped, true);
});

test('Pass starts the recorded strike at its onset; other cues and fallback are unchanged', () => {
  const { run, sources } = fixture();
  run('SFX.passKnock(); playBuffer({}); recordedKnock = { duration: .4 }; SFX.passKnock();');
  assert.deepEqual(sources.map(s => s.startArgs), [[0, .555], [0, 0], [0, 0]]);
  run('setFeedbackSettings({ sound: false }, { refreshUi: false }); SFX.passKnock();');
  assert.equal(sources.length, 3);
});
