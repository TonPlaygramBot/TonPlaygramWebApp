import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSnakeGiftAudio } from '../webapp/src/games/snake/snakeGiftAudio.mjs';

function setup() {
  const jobs = new Map();
  const tracks = [];
  let sequence = 0;
  let muted = false;
  let volume = 0.5;
  const cue = createSnakeGiftAudio({
    isMuted: () => muted,
    getVolume: () => volume,
    createAudio: (url) => {
      const track = new EventTarget();
      Object.assign(track, {
        url, played: 0, paused: 0,
        play() { this.played++; },
        pause() { this.paused++; },
      });
      tracks.push(track);
      return track;
    },
    schedule: (work, ms) => { jobs.set(++sequence, { work, ms }); return sequence; },
    cancel: (id) => jobs.delete(id),
  });
  return {
    cue, tracks, jobs,
    mute(value) { muted = value; },
    gain(value) { volume = value; },
    run() {
      const [id, { work }] = jobs.entries().next().value;
      jobs.delete(id);
      work();
    },
  };
}

test('initial mute does not construct or schedule named, laugh or generic gift media', () => {
  const { cue, tracks, jobs, mute } = setup();
  mute(true);
  for (const id of ['coffee_boost', 'magic_trick', 'fireworks', 'surprise_box', 'bullseye', 'laugh_bomb', 'other']) {
    cue.play(id, '/cue.mp3', '/bomb.mp3');
  }
  assert.equal(tracks.length, 0);
  assert.equal(jobs.size, 0);
});

test('mute/route cleanup stops active sounds and cancels queued Bullseye', () => {
  const { cue, tracks, jobs, mute } = setup();
  cue.play('laugh_bomb', '', '/bomb.mp3');
  cue.play('bullseye', '/bullseye.mp3');
  assert.deepEqual(tracks.map((x) => x.url), ['/bomb.mp3', '/assets/sounds/Haha.mp3']);
  assert.deepEqual([...jobs.values()].map((x) => x.ms), [5000, 2500]);
  mute(true);
  cue.stopAll();
  assert.deepEqual(tracks.map((x) => [x.played, x.paused]), [[1, 1], [1, 1]]);
  assert.equal(jobs.size, 0);
});

test('delayed start reads fresh mute and ambient volume; existing offsets/timers are retained', () => {
  const { cue, tracks, jobs, mute, gain, run } = setup();
  cue.play('bullseye', '/bullseye.mp3');
  mute(true);
  run();
  assert.equal(tracks.length, 0);
  mute(false);
  cue.play('bullseye', '/bullseye.mp3');
  gain(0.25);
  run();
  assert.equal(tracks[0].volume, 0.25);
  gain(0.75);
  cue.syncVolume();
  assert.equal(tracks[0].volume, 0.75);
  cue.play('coffee_boost', '/coffee.mp3');
  assert.equal(tracks[1].currentTime, 4);
  assert.equal(jobs.values().next().value.ms, 4000);
  run();
  assert.equal(tracks[1].paused, 1);
});

test('Snake gift callback still animates, but delegates playback with shared mute wiring', () => {
  const file = readFileSync(new URL('../webapp/src/pages/Games/SnakeAndLadder.jsx', import.meta.url), 'utf8');
  const begin = file.indexOf('onGiftSent={({ from, to, gift }) => {');
  const end = file.indexOf('animation.onfinish = () => icon.remove();', begin);
  assert.ok(begin > 0 && end > begin);
  const gift = file.slice(begin, end);
  assert.match(gift, /snakeGiftAudio\.play\(gift\.id, giftSounds\[gift\.id\], SNAKE_SFX\.bomb\)/);
  assert.match(gift, /icon\.animate/);
  assert.doesNotMatch(gift, /new Audio|scheduleTimeout/);
  assert.match(file, /if \(nextMuted\) snakeGiftAudio\.stopAll\(\)/);
  assert.match(file, /removeEventListener\('gameMuteChanged', handler\);\s*snakeGiftAudio\.stopAll\(\)/);
});
