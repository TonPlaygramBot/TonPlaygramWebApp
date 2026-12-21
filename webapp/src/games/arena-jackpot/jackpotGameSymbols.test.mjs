import test from 'node:test';
import assert from 'node:assert/strict';
import {JACKPOT_SYMBOLS,JACKPOT_ODDS,beginJackpotSpin,createJackpotState} from './jackpotCore.mjs';
import {jackpotGamePiece,labelJackpotGameSymbols} from './jackpotGameSymbols.mjs';

test('all six existing outcomes display distinct TonPlayGram game pieces',()=>{
 const actual=labelJackpotGameSymbols(JACKPOT_SYMBOLS);
 assert.deepEqual(actual.map(s=>s.label),['Pool Royale','Domino Royal 3D','Chess Battle Royal','Murlan Royale','Ludo Battle Royal','Bowling Royale · Bonus']);
 assert.equal(new Set(actual.map(s=>s.faceLabel)).size,6);
 for(const s of actual) assert.ok(jackpotGamePiece(s.id)?.piece&&s.faceLabel.length<=16);
 assert.equal(jackpotGamePiece('__proto__'),null);
});
test('new reel names have no effect on existing IDs, weights, points or Bowling odds',()=>{
 const expected=[['chip',7,35],['bolt',5,45],['crown',4,60],['gem',3,80],['star',2,120],['bonus',7,70]];
 const table=symbols=>symbols.map(s=>[s.id,s.weight,s.threePoints]);
 assert.deepEqual(table(JACKPOT_SYMBOLS),expected);
 assert.deepEqual(table(labelJackpotGameSymbols(JACKPOT_SYMBOLS)),expected);
 assert.equal(JACKPOT_ODDS.bonusProbability,1/64);
 assert.deepEqual(beginJackpotSpin(createJackpotState({runId:'same-local-run'}),()=>21).spin.reels,['bonus','bonus','bonus']);
});
