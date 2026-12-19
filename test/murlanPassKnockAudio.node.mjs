import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../webapp/src/pages/Games/MurlanRoyaleArena.jsx', import.meta.url), 'utf8');
const offset = source.match(/const PASS_KNOCK_SOUND_OFFSET_S = [\d.]+;/)?.[0];
const cue = source.match(/onPassKnock: (\(\) => \{[\s\S]+?\n        \})\n      \}\);/)?.[1];
assert.ok(offset && cue, 'extract the real Murlan pass cue, independently of normal turn feedback');

function fixture(options = {}) {
  const played = [];
  let time = 0;
  const sound = {
    readyState: 4, duration: 4.205,
    get currentTime() { return time; },
    set currentTime(value) { if (options.failSeek) throw new Error('seek failed'); time = value; },
    play() { played.push(time); return Promise.resolve(); },
    ...options.media
  };
  vm.runInNewContext(offset + ' ;(' + cue + ')();', {
    document: { hidden: !!options.hidden },
    soundsRef: { current: { turn: options.absent ? null : sound } },
    isGameMuted: () => !!options.muted,
    getGameVolume: () => options.volume ?? 1
  });
  return played;
}

test('Murlan PASS seeks to the last and only audible wooden strike', () => {
  assert.deepEqual(fixture(), [2.55]);
  assert.match(source, /turnSound.currentTime = 0;/, 'regular turn cue still starts at zero');
});

test('mute, unready or unseekable recording never emits an early or late pass cue', () => {
  for (const options of [
    { hidden: true }, { muted: true }, { volume: 0 }, { absent: true },
    { media: { readyState: 1 } }, { media: { duration: 2.55 } },
    { media: { duration: NaN } }, { failSeek: true }
  ]) assert.deepEqual(fixture(options), []);
});
