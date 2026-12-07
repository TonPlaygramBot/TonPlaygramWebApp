import assert from 'node:assert/strict';
import test from 'node:test';
import {environmentAt} from '../webapp/src/games/tirana-environment/weatherCore.mjs';
import {royaleWeatherForRound,withRoyaleWeather,royaleAtmospherePalette} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleWeather.mjs';

test('accepted round indexes start clear and keep Night, Fog, and Rain without a clock or random input',()=>{
 assert.deepEqual(Array.from({length:7},(_,i)=>royaleWeatherForRound(i).name),
  ['Clear','Night','Fog','Rain','Clear','Night','Fog']);
 for(const bad of [undefined,NaN,Infinity,-1,.5,Number.MAX_SAFE_INTEGER+1,'2'])
  assert.equal(royaleWeatherForRound(bad),undefined);
});

test('Career and practice keep the exact unmodified city environment',()=>{
 const normal=environmentAt(42,713);
 assert.strictEqual(withRoyaleWeather(normal,undefined),normal);
 assert.equal(normal.name,environmentAt(42,713).name);
});

test('visual profile stays fixed across match time and reuses meaningful rain and fog inputs',()=>{
 const distinct=Array.from({length:4},(_,i)=>royaleWeatherForRound(i));
 const [clear,night,fog,rain]=distinct;
 assert.ok(clear.rain===0&&clear.night===0&&clear.sunHeight>0.65&&clear.daylight===1);
 assert.ok(clear.fog<night.fog&&clear.fog<fog.fog&&clear.fog<rain.fog);
 const palette=royaleAtmospherePalette(clear);
 assert.ok(Object.isFrozen(palette));
 for(const other of [undefined,night,fog,rain]) assert.equal(royaleAtmospherePalette(other),undefined);
 assert.ok(night.night>.8&&night.daylight>0&&night.rain===0);
 assert.ok(fog.rain===0&&fog.fog>2.5*rain.fog);
 // In Three's exponential fog model the new Fog stays readable nearby.
 assert.ok(Math.exp(-(fog.fog**2)*75**2)>.9);
 assert.ok(rain.rain>.7&&rain.wetness>=rain.rain);
 for(const choice of distinct){
  const frozen=withRoyaleWeather(environmentAt(123,0),choice);
  assert.deepEqual(withRoyaleWeather(environmentAt(456,2175),choice),frozen);
  assert.ok(Object.isFrozen(choice));
 }
});
