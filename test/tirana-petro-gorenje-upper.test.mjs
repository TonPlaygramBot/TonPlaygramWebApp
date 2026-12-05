import assert from 'node:assert/strict';
import test from 'node:test';
import {WORLD as streets} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {petroGorenjeUpperParts,GORENJE_UPPER_ID,PETRO_GAP_UPPER_ID} from '../webapp/src/games/tirana-tabakeve/petroGorenjeUpperParts.mjs';
import {mappedApartmentWindowRows} from '../webapp/src/games/tirana-neighbourhood/mappedApartmentWindowRows.mjs';

const area=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-a[1]*b[0];},0))/2;

test('Gorenje has one unchanged plinth and one partial raised residential mass',()=>{
 const host=NEIGHBOURHOOD.buildings.find(b=>b.id==='1227869699');
 const [part]=petroGorenjeUpperParts(NEIGHBOURHOOD.buildings);
 assert.ok(area(part.p)/area(host.p)>.35&&area(part.p)/area(host.p)<.70);
 assert.ok(part.p.every(([x,z])=>x>=988.5&&z<=210.5));
 assert.equal(part.minHeight,host.h);
 assert.equal(part.minY,host.h);
 assert.equal(part.neighbourhood,true);
 assert.equal(part.h,28.8);
 assert.equal(part.tags['building:levels'],undefined);
 for(const world of [streets,november,racing]){
  assert.deepEqual(world.buildings.filter(b=>b.id===GORENJE_UPPER_ID),[part]);
  const existing=world.buildings.filter(b=>b.id===host.id);
  assert.equal(existing.length,1);
  assert.equal(existing[0].h,3.2);
  assert.deepEqual(existing[0].p,host.p);
  assert.deepEqual(existing[0].tags,host.tags);
 }
 const rows=mappedApartmentWindowRows(part);
 assert.equal(rows.length,8);
 assert.ok(rows.every(({y,height})=>y-height/2>=host.h&&y+height/2<=part.h));
});


test('the west upper mass restores the tower beside Vjosa without closing the mapped footway',()=>{
 const westId=PETRO_GAP_UPPER_ID;
 const host=NEIGHBOURHOOD.buildings.find(b=>b.id==='1227869699');
 const [east,west]=petroGorenjeUpperParts(NEIGHBOURHOOD.buildings);
 assert.equal(east.id,GORENJE_UPPER_ID);
 assert.equal(west.id,westId);
 assert.equal(west.minHeight,host.h);
 assert.equal(west.visualLevels,9);
 assert.equal(west.tags['building:levels'],undefined);
 assert.equal(mappedApartmentWindowRows(west).length,8);
 assert.ok(west.p.every(([x,z])=>x<=987.8&&z<=219));
 assert.ok(east.p.every(([x])=>x>=988.5));
 assert.ok(area(west.p)>250&&area(west.p)+area(east.p)<area(host.p));
 const footway=NEIGHBOURHOOD.roads.filter(r=>r.way==='1227869698');
 assert.equal(footway.length,1);
 assert.ok(footway[0].walk);
 for(const world of [streets,november,racing]){
  assert.deepEqual(world.buildings.filter(b=>b.id===westId),[west]);
  assert.deepEqual(world.buildings.filter(b=>b.id===host.id),[host]);
  assert.deepEqual(world.roads.filter(r=>r.way==='1227869698'),footway);
  // X separation alone certifies the entire walkway clears both raised shells.
  assert.ok(Math.min(...west.p.map(([x])=>x))-Math.max(footway[0].a[0],footway[0].b[0])>footway[0].w/2);
 }
});
