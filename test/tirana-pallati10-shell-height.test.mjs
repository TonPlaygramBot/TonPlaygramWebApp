import assert from 'node:assert/strict';
import test from 'node:test';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {WORLD as streets} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';

test('raises only the existing Pallati 10 shell and retains its mapped outline and tags',()=>{
 const original=NEIGHBOURHOOD.buildings.find(b=>b.id==='415633438');
 assert.equal(original.h,3.2);
 for(const world of [streets,november,racing]){
  const copies=world.buildings.filter(b=>b.id===original.id);
  assert.equal(copies.length,1);
  const [b]=copies;
  assert.equal(b.originalHeight,3.2);
  assert.equal(b.h,16);
  assert.deepEqual(b.p,original.p);
  assert.deepEqual(b.tags,original.tags);
  assert.equal(world.buildings.find(b=>b.id==='415633439').h,16);
 }
});
