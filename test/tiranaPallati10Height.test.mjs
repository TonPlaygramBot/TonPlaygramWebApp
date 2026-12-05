import assert from 'node:assert/strict';
import test from 'node:test';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {WORLD as streets} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {facadeModules} from '../webapp/src/games/tirana-city-completion/facadeCore.mjs';

test('Pallati 10 gains four upper window bands without replacing its source outline in either game',()=>{
 const original=NEIGHBOURHOOD.buildings.find(b=>b.id==='415633438');
 assert.equal(original.h,3.2);
 for(const world of [streets,november,racing]){
  const copies=world.buildings.filter(b=>b.id===original.id);
  assert.equal(copies.length,1);
  const [b]=copies;
  assert.equal(b.originalHeight,3.2);
  assert.equal(b.h,16);
  assert.deepEqual(b.p,original.p);
  assert.equal(b.tags['building:levels'],original.tags['building:levels']);
  const windows=facadeModules(b,{allowEstimatedHeight:true}).filter(m=>m.model==='window_bay');
  assert.deepEqual([...new Set(windows.map(m=>Math.round(m.y*10)/10))].sort((a,b)=>a-b),[4.7,7.9,11.1,14.3]);
  assert.equal(world.buildings.find(b=>b.id==='415633439').h,16);
 }
});
