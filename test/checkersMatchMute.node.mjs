import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../webapp/src/pages/Games/CheckersBattleRoyal.jsx', import.meta.url), 'utf8');
const start = source.indexOf('function playCheckersFeedback(');
const end = source.indexOf('\nconst MOVE_SOUND_URL', start);
assert.ok(start >= 0 && end > start);

test('Checkers skips muted sounds and uses current volume on the next move', () => {
  let muted = true;
  let volume = 0.6;
  let plays = 0;
  const audio = { currentTime: 3, volume: 1, play() {
    plays++;
    return Promise.resolve();
  } };
  const play = new Function('isGameMuted', 'getGameVolume',
    source.slice(start, end) + '\nreturn playCheckersFeedback;'
  )(() => muted, () => volume);
  play(audio);
  assert.equal(plays, 0);
  assert.equal(audio.currentTime, 3);
  muted = false;
  play(audio);
  assert.equal(plays, 1);
  assert.equal(audio.currentTime, 0);
  assert.equal(audio.volume, 0.6);
  volume = 0.25;
  play(audio, 0.72);
  assert.equal(plays, 2);
  assert.equal(audio.volume, 0.18);
});
