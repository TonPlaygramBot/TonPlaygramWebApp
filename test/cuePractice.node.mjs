import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyVisit, recordVisit, visitAdvice, readVisit, saveVisit } from '../webapp/src/games/shared/cuePractice.js';
import { advanceDrill, TRAINING_LEVELS, loadTrainingProgress } from '../webapp/src/utils/snookerRoyalTrainingProgress.js';

const shot = (prev, options = {}) => recordVisit(prev, {local:true, pots:1, contact:true, ...options});

test('coaching recognises clean pots, visits, safety, miss, scratch and AI changes', () => {
  const first = shot(emptyVisit, {pots:2});
  const run = shot(first);
  assert.equal(run.run, 3);
  assert.equal(run.scoringShots, 2);
  assert.equal(run.best, 3);
  const safety = shot(run, {pots:0});
  assert.equal(safety.clean, 3);
  assert.equal(safety.run, 0);
  const miss = shot(safety, {contact:false});
  assert.equal(miss.clean, 0);
  const ai = shot(run, {local:false, pots:5});
  assert.deepEqual(ai, {...run, clean:0, run:0});
  const foul = shot(run, {foul:true});
  assert.equal(foul.pots, 3);
  assert.equal(foul.fouls, 1);
  const scratch = shot(foul, {scratch:true, foul:true});
  assert.equal(scratch.pots, 3);
  assert.equal(scratch.fouls, 2);
  assert.match(visitAdvice(scratch), /exit line/);
});

test('all fifty Snooker tasks have reachable thresholds, no skip or credit for a losing frame', () => {
  let progress = {completed:[],lastLevel:1};
  for (const task of TRAINING_LEVELS) {
    assert.equal(task.level, progress.lastLevel);
    assert.equal(advanceDrill(progress, task.level, shot(emptyVisit, {foul:true})), null);
    let visit = emptyVisit;
    for (let i=1; i<=task.target; i++) {
      visit = shot(visit);
      const next = advanceDrill(progress, task.level, visit);
      if (i<task.target) assert.equal(next,null);
      else progress=next;
    }
  }
  assert.equal(progress.completed.length, 50);
  assert.equal(progress.lastLevel, 50);
  assert.equal(advanceDrill(progress,50,emptyVisit),null);
});

test('warm-up summaries remain separate by sport and mode and never write the career save', () => {
  const data = new Map();
  globalThis.window = {
    sessionStorage: {getItem:key=>data.get(key),setItem:(key,v)=>data.set(key,v)},
    localStorage: {getItem:()=>JSON.stringify({completed:[3,1,1,-1,51,2.5],lastLevel:3})}
  };
  try {
    saveVisit('poolroyale', 'training', shot(emptyVisit));
    assert.equal(readVisit('poolroyale','training').pots,1);
    assert.equal(readVisit('poolroyale','career'),null);
    assert.equal(readVisit('snookerroyale','training'),null);
    assert.deepEqual(loadTrainingProgress().completed,[1,3]);
  } finally {delete globalThis.window;}
});
