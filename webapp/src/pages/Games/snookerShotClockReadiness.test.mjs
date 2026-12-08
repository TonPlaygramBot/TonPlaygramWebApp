import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

// Exercise the actual effect with deterministic timer callbacks. This does not
// need the table assets, a renderer, or an authenticated player.
const source = readFileSync(new URL('./SnookerRoyal.jsx', import.meta.url), 'utf8');
const intervalDuration = source.indexOf('    const duration = playerTurn === 0 ? 60 : 3;');
const clockStart = source.lastIndexOf('  useEffect(() => {', intervalDuration);
const clockEnd = source.indexOf('\n\n  useEffect', clockStart + 1);
assert.ok(clockStart > 0 && clockEnd > clockStart);
const effect = source.slice(clockStart, clockEnd);
const readiness = /^  const shotClockReady = (.*);$/m.exec(source)?.[1] || 'true';
const ready = new Function('isOnlineMatch', 'shotReady', 'err', 'tableLoadError', 'return ' + readiness);
const dependencies = ['useEffect','isTraining','trainingModeState','shotClockReady','hud','frameState','careerMatch',
  'aiOpponentEnabled','setTimer','timerWarnedRef','shotClockExpiryPendingRef','clearInterval','timerRef',
  'setInterval','playTurnKnock','queueMicrotask','commitShotClockExpiry','aiShoot','turnCycle'];
const render = new Function(...dependencies, effect);
function fixture() {
  let timer = 60, scheduled = null, cleanup, expired = 0, aiCalls = 0, pending = [];
  const timerRef = {current:null};
  const warned = {current:false}, expiry = {current:false};
  const setup = (options={}) => {
    cleanup?.();
    const {online=false, loaded=false, err=null, tableError=false, turn=0} = options;
    render(cb=>{cleanup=cb();}, false, null, ready(online, loaded, err, tableError),
      {turn, over:false}, {meta:{}}, null, !online,
      value=>{timer=typeof value==='function'?value(timer):value;}, warned, expiry,
      ()=>{scheduled=null;}, timerRef, cb=>{scheduled=cb; return 1;},
      ()=>{}, cb=>pending.push(cb), ()=>expired++, {current:()=>aiCalls++}, 0);
  };
  return {setup,ticks:(n)=>{for(let i=0;i<n;i++)scheduled?.();}, flush:()=>{for(const cb of pending.splice(0))cb();},
    get timer(){return timer;}, get expired(){return expired;}, get aiCalls(){return aiCalls;}};
}

test('local Snooker clock waits for the table and restarts at a full turn after a graphics reset', () => {
  const f=fixture();
  f.setup(); f.ticks(65); f.flush();
  assert.equal(f.timer,null); assert.equal(f.expired,0);
  f.setup({loaded:true});
  assert.equal(f.timer,60);
  f.ticks(4); assert.equal(f.timer,56);
  f.setup({loaded:true,err:'WebGL context lost'}); f.ticks(65); f.flush();
  assert.equal(f.timer,null); assert.equal(f.expired,0);
  f.setup({loaded:true,tableError:true,turn:1}); f.ticks(10);
  assert.equal(f.timer,null); assert.equal(f.aiCalls,0);
  f.setup({loaded:true,turn:1}); f.ticks(3);
  assert.equal(f.aiCalls,1);
});

test('an offline graphics reset invalidates an expiry that was already queued', () => {
  const f=fixture();
  f.setup({loaded:true}); f.ticks(60);
  f.setup({err:'renderer reset'}); f.flush();
  assert.equal(f.expired,0);
  f.setup({loaded:true}); f.ticks(60); f.flush();
  assert.equal(f.expired,1);
});

test('online player clock does not wait for local graphics readiness', () => {
  const f=fixture();
  f.setup({online:true,err:'graphics unavailable'}); f.ticks(2);
  assert.equal(f.timer,58);
  f.ticks(58); f.flush();
  assert.equal(f.expired,1);
});
