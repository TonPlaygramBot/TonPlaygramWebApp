import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createAirHockeyTableSounds } from './tableSounds.mjs';

function fixture() {
  const sounds = Object.fromEntries(['hit', 'post', 'goal', 'whistle'].map(id => [
    id, { plays: 0, pauses: 0, play() { this.plays++; return Promise.resolve(); }, pause() { this.pauses++; } }
  ]));
  const jobs = new Set(), clock = [];
  let muted = false, ready = true;
  const table = createAirHockeyTableSounds({
    readClip: id => sounds[id], isMuted: () => muted, isReady: () => ready, getVolume: () => 0.5,
    defer: (fn, ms) => { const job = { fn, ms }; jobs.add(job); clock.push(job); return job; },
    cancel: job => jobs.delete(job)
  });
  return { table, sounds, jobs, clock, mute: () => { muted = true; table.stop(); }, lock: () => { ready = false; } };
}

test('a previous impact timeout cannot cut off a newer clip', () => {
  const f = fixture();
  f.table.play('hit');
  f.table.play('hit');
  assert.equal(f.sounds.hit.plays, 2);
  assert.equal(f.jobs.size, 1);
  assert.equal(f.clock[1].ms, 700);
  f.clock[0].fn();
  assert.equal(f.sounds.hit.pauses, 0);
  f.clock[1].fn();
  assert.equal(f.sounds.hit.pauses, 1);
});

test('muting terminates active table sounds and prevents new ones', () => {
  const f = fixture();
  f.table.play('goal');
  f.table.play('post');
  f.mute();
  f.table.play('hit');
  assert.equal(f.sounds.goal.pauses, 1);
  assert.equal(f.sounds.post.pauses, 1);
  assert.equal(f.sounds.hit.plays, 0);
  assert.equal(f.jobs.size, 0);
  for (const job of f.clock) job.fn();
  assert.equal(f.sounds.goal.pauses, 1);
});

test('the actual post handler keeps visual feedback while muted or waiting for an audio gesture', () => {
  const source = readFileSync(new URL('../AirHockey3D.jsx', import.meta.url), 'utf8');
  const start = source.indexOf('    const playPost = () => {');
  const end = source.indexOf('\n    const playGoal', start);
  assert.ok(start >= 0 && end > start);
  const deps = [
    'tableSounds','isGameMuted','audioRef','audioStartedRef','setPostPopup','clearTimeout','postTimeoutRef','setTimeout',
    'lastTouchRef','playerNameRef','aiNameRef','enqueueAirHockeyCommentaryEventRef','scoreRef','resolveScoreline'
  ];
  const playPost = new Function(...deps, source.slice(start, end) + '\nplayPost();');
  for (const muted of [true,false]) {
    const f = fixture();
    muted ? f.mute() : f.lock();
    let flashed = false, timer = 0;
    playPost(
      f.table, () => muted, { current: {} }, { current: muted }, value => { flashed = value; },
      () => {}, { current: null }, (_, ms) => { timer = ms; }, { current: 'player' },
      { current: 'Player' }, { current: 'AI' }, { current: () => {} },
      { current: { left: 0, right: 1 } }, () => '0–1'
    );
    assert.equal(f.sounds.post.plays, 0);
    assert.equal(flashed, true);
    assert.equal(timer, 900);
  }
});

test('runtime dispatches the existing post feedback exactly once without scoring or ordinary rail sound', () => {
 const source=readFileSync(new URL('../AirHockey3D.jsx', import.meta.url),'utf8');
 const branch=source.match(/\} else if \(railContact === 'post'\) \{([\s\S]*?)\} else if \(railContact === 'rail'\) \{([\s\S]*?)\}/);
 assert.ok(branch,'post and rail contacts must dispatch separately in runtime');
 let post=0,hit=0;
 const dispatch=new Function('railContact','playPost','playHit',`if(false){}else if(railContact==='post'){${branch[1]}}else if(railContact==='rail'){${branch[2]}}`);
 dispatch('post',()=>post++,()=>hit++);assert.equal(post,1);assert.equal(hit,0);
 dispatch('rail',()=>post++,()=>hit++);assert.equal(post,1);assert.equal(hit,1);
});
