import assert from 'node:assert/strict';
import test from 'node:test';
import {
  JACKPOT_ODDS, JACKPOT_SYMBOLS, JACKPOT_STORAGE_KEY, createJackpotState, createSeededJackpotRng,
  evaluateJackpotReels, beginJackpotSpin, revealJackpotSpin, settleJackpotSpin, rollJackpotBonus,
  completeJackpotBonus, isValidJackpotState, loadJackpotState, saveJackpotState, resetJackpotState
} from '../webapp/src/games/arena-jackpot/jackpotCore.mjs';
import { FULL_RACK, simulateBowlingRoll } from '../webapp/src/games/bowling-royale/bowlingCore.mjs';

const fresh = () => createJackpotState({ runId: 'arena-qa' });
const samples = (...numbers) => {
  let index = 0;
  return () => {
    assert.ok(index < numbers.length, 'random generator oversampled');
    return numbers[index++];
  };
};
const bonus = () => {
  const spin = beginJackpotSpin(fresh(), samples(21,22,27));
  const result = revealJackpotSpin(spin, spin.spin.id);
  return settleJackpotSpin(result, spin.spin.id);
};
const memoryStorage = () => {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => { items.set(key, value); }
  };
};

test('transparent odds are exact for independent equal strips and fully cover all outcomes', () => {
  assert.equal(JACKPOT_ODDS.reelCount, 3);
  assert.equal(JACKPOT_ODDS.totalWeight, 28);
  assert.equal(JACKPOT_ODDS.bonusProbability, 1 / 64);
  assert.ok(Math.abs(JACKPOT_ODDS.symbols.reduce((n, s) => n + s.probability, 0) - 1) < 1e-14);
  let pairs=0, triples=0, misses=0, bonuses=0;
  const strip=JACKPOT_SYMBOLS.flatMap((s) => Array(s.weight).fill(s.id));
  for(const a of strip) for(const b of strip) for(const c of strip) {
    const { kind } = evaluateJackpotReels([a,b,c]);
    if(kind==='pair') pairs++;
    else if(kind==='miss') misses++;
    else { triples++; if(kind==='bonus') bonuses++; }
  }
  const combinations=strip.length ** 3;
  assert.ok(Math.abs(pairs/combinations-JACKPOT_ODDS.pairProbability)<1e-14);
  assert.ok(Math.abs(triples/combinations-JACKPOT_ODDS.tripleProbability)<1e-14);
  assert.ok(Math.abs(misses/combinations-JACKPOT_ODDS.missProbability)<1e-14);
  assert.equal(bonuses/combinations,JACKPOT_ODDS.bonusProbability);
});

test('all weight boundaries resolve correctly and a uint32 tail sample is rejected', () => {
  const strip = JACKPOT_SYMBOLS.flatMap((symbol) => Array(symbol.weight).fill(symbol.id));
  for (let sample = 0; sample < strip.length; sample++) {
    const next = beginJackpotSpin(fresh(), samples((2 ** 32) - 1, sample,7,14));
    assert.deepEqual(next.spin.reels, [strip[sample], strip[7], strip[14]]);
  }
  assert.throws(() => beginJackpotSpin(fresh(), samples(-1)), /sample/);
  assert.throws(() => beginJackpotSpin(fresh(), () => (2 ** 32) - 1), /draw/);
  assert.throws(() => evaluateJackpotReels([,,]), /reels/);
});

test('seeded deterministic replay and default browser entropy produce valid outcomes', () => {
  const sequence = (seed) => {
    const rng = createSeededJackpotRng(seed);
    return Array.from({ length: 12 }, () => beginJackpotSpin(fresh(), rng).spin.reels);
  };
  assert.deepEqual(sequence(204),sequence(204));
  assert.notDeepEqual(sequence(204),sequence(205));
  const spin = beginJackpotSpin(fresh());
  assert.equal(isValidJackpotState(spin),true);
  assert.ok(Object.isFrozen(JACKPOT_ODDS.symbols));
});

test('reel outcome is fixed at start; stale, early and repeat effects cannot settle again', () => {
  const idle = fresh();
  const spinning = beginJackpotSpin(idle, samples(0,0,0));
  const id = spinning.spin.id;
  assert.deepEqual(spinning.spin.reels,['chip','chip','chip']);
  assert.equal(id,'arena-qa:1');
  assert.equal(spinning.phase,'spinning');
  assert.equal(idle.phase,'idle');
  assert.equal(beginJackpotSpin(spinning, () => { throw new Error('unexpected draw'); }), spinning);
  assert.equal(settleJackpotSpin(spinning,id),spinning);
  assert.equal(revealJackpotSpin(spinning,'a-stale-id'),spinning);
  const result = revealJackpotSpin(spinning,id);
  assert.equal(result.phase,'result');
  assert.equal(result.points,0);
  const settled = settleJackpotSpin(result,id);
  assert.equal(settled.points,35);
  assert.equal(settled.spinsPlayed,1);
  assert.equal(settled.history.length,1);
  assert.equal(settleJackpotSpin(settled,id),settled);
  assert.equal(revealJackpotSpin(settled,id),settled);
  assert.equal(beginJackpotSpin(settled,samples(0,8,15)).spin.id,'arena-qa:2');
});

test('mixed symbols never read as a jackpot: only three badges launch the skill round', () => {
  const pair = evaluateJackpotReels(['bonus','gem','bonus']);
  assert.deepEqual(pair, { kind:'pair',points:10,qualifiesBonus:false });
  assert.equal(evaluateJackpotReels(['chip','star','gem']).points,0);
  assert.equal(evaluateJackpotReels(['star','star','star']).points,120);
  const spin = beginJackpotSpin(fresh(),samples(21,16,25));
  const complete = settleJackpotSpin(revealJackpotSpin(spin,spin.spin.id),spin.spin.id);
  assert.equal(complete.bonus,null);
  assert.equal(complete.phase,'settled');
  assert.equal(complete.points,10);
});

test('one qualifying spin opens one actual Bowling round with three fresh racks', () => {
  const state = bonus(), id = state.spin.id;
  assert.equal(state.phase,'bonus');
  assert.equal(state.points,0);
  assert.equal(settleJackpotSpin(state,id),state);
  assert.equal(completeJackpotBonus(state,id),state);
  const strike = { start:-.75,aim:.04,power:.55,spin:0 };
  const gutter = { start:0,aim:.86,power:.9,spin:0 };
  const first = rollJackpotBonus(state,id,strike,0);
  const reference = simulateBowlingRoll({ ...strike, matchDeliveryCount:0 },FULL_RACK);
  assert.deepEqual(first.delivery.knockedIds,reference.knockedIds);
  assert.deepEqual(first.delivery.ballPath,reference.ballPath);
  assert.equal(first.delivery.knockedCount,10);
  assert.equal(first.state.bonus.attempts,1);
  assert.equal(first.state.bonus.totalPins,10);
  assert.equal(rollJackpotBonus(first.state,id,strike,0).state,first.state);
  assert.equal(rollJackpotBonus(first.state,'a-stale-id',strike).state,first.state);
  const second = rollJackpotBonus(first.state,id,gutter,1);
  assert.equal(second.delivery.inputStandingMask,FULL_RACK);
  assert.equal(second.delivery.gutter,true);
  assert.equal(second.state.bonus.totalPins,10);
  const third = rollJackpotBonus(second.state,id,strike,2);
  assert.equal(third.delivery.inputStandingMask,FULL_RACK);
  assert.equal(third.state.bonus.totalPins,20);
  assert.equal(rollJackpotBonus(third.state,id,strike).delivery,null);
  const final = completeJackpotBonus(third.state,id);
  assert.equal(final.phase,'settled');
  assert.equal(final.points,130);
  assert.deepEqual(final.history[0],{id,reels:['bonus','bonus','bonus'],basePoints:70,bonusPoints:60,points:130});
  assert.equal(completeJackpotBonus(final,id),final);
  assert.ok(isValidJackpotState(final));
});

test('local restore keeps the same pending reels and same bonus rack count across reloads', () => {
  const store = memoryStorage();
  const pending = beginJackpotSpin(fresh(), samples(22,22,22));
  const id = pending.spin.id;
  assert.equal(saveJackpotState(store,pending),true);
  const reloaded = loadJackpotState(store);
  assert.deepEqual(reloaded,pending);
  assert.equal(beginJackpotSpin(reloaded, () => { throw new Error('cannot reroll offline result'); }),reloaded);
  const challenge = settleJackpotSpin(revealJackpotSpin(reloaded,id),id);
  const rolled = rollJackpotBonus(challenge,id,{ aim:.86 }).state;
  assert.equal(saveJackpotState(store,rolled),true);
  const resumed = loadJackpotState(store);
  assert.equal(resumed.phase,'bonus');
  assert.equal(resumed.bonus.attempts,1);
  assert.equal(resumed.bonus.deliveries[0].id,`${id}/ball-1`);
  assert.deepEqual(resumed,rolled);
});

test('history stays bounded while cumulative arcade points and unique IDs remain correct', () => {
  let state = fresh();
  for(let spin=0; spin<77; spin++) {
    const started = beginJackpotSpin(state,samples(0,0,0));
    state=settleJackpotSpin(revealJackpotSpin(started,started.spin.id),started.spin.id);
  }
  assert.equal(state.history.length,24);
  assert.equal(state.historyOffset,53);
  assert.equal(state.archivedPoints,53*35);
  assert.equal(state.points,77*35);
  assert.equal(state.history[0].id,'arena-qa:54');
  assert.equal(state.history.at(-1).id,'arena-qa:77');
  const store = memoryStorage();
  assert.equal(saveJackpotState(store,state),true);
  assert.deepEqual(loadJackpotState(store),state);
});

test('malformed, oversized and inconsistent storage recover to a safe new idle session', () => {
  const store = memoryStorage();
  const phase = bonus();
  const rolled=rollJackpotBonus(phase,phase.spin.id,{aim:.86}).state;
  store.setItem(JACKPOT_STORAGE_KEY,'not JSON');
  assert.equal(loadJackpotState(store).phase,'idle');
  store.setItem(JACKPOT_STORAGE_KEY,'a'.repeat(25_000));
  assert.equal(loadJackpotState(store).phase,'idle');
  const broken = structuredClone(rolled);
  broken.bonus.totalPins = 30;
  assert.equal(isValidJackpotState(broken),false);
  assert.equal(saveJackpotState(store,broken),false);
  store.setItem(JACKPOT_STORAGE_KEY,JSON.stringify(broken));
  assert.equal(loadJackpotState(store).points,0);
});

test('reset clears queued reels and settled local points; unavailable storage leaves a playable session', () => {
  const store=memoryStorage();
  const active=bonus();
  assert.equal(saveJackpotState(store,active),true);
  const reset=resetJackpotState(store);
  assert.notEqual(reset.runId,active.runId);
  assert.equal(reset.phase,'idle');
  assert.equal(reset.points,0);
  assert.deepEqual(loadJackpotState(store),reset);
  const broken={ getItem:()=>{throw new Error('privacy');}, setItem:()=>{throw new Error('quota');} };
  assert.equal(saveJackpotState(broken,reset),false);
  assert.equal(loadJackpotState(broken).phase,'idle');
  assert.equal(beginJackpotSpin(resetJackpotState(broken),samples(1,8,14)).phase,'spinning');
});
