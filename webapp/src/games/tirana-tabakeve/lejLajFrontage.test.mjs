import assert from 'node:assert/strict';
import test from 'node:test';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {TRACKS,makeTrack} from '../kartroyale/simulation.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import {lejLajFrontage,LEJ_LAJ_ID} from './lejLajFrontage.mjs';

test('the branch maps to the retained Vath Koreshi-facing wall, not the Grand branch',()=>{
 const bay=lejLajFrontage(NEIGHBOURHOOD);
 assert.equal(bay?.buildingId,'728217060');
 assert.equal(bay?.name,'LEJ & LAJ');
 assert.equal(bay?.style,'lej');
 assert.ok(Math.sin(bay.yaw)<-.98);
 assert.equal(lejLajFrontage({...NEIGHBOURHOOD,storefronts:NEIGHBOURHOOD.storefronts.filter(s=>s.id!==LEJ_LAJ_ID)}),null);
});

test('the pane is omitted when the reviewed profile or clear street envelope changes',()=>{
 const buildings=NEIGHBOURHOOD.buildings.map(b=>String(b.id)==='728217060'?{...b,h:2.7}:b);
 assert.equal(lejLajFrontage({...NEIGHBOURHOOD,buildings}),null);
 assert.equal(lejLajFrontage(NEIGHBOURHOOD,()=>true),null);
 const roads=NEIGHBOURHOOD.roads.map(r=>r.way==='229347225'?{...r,w:8}:r);
 assert.equal(lejLajFrontage({...NEIGHBOURHOOD,roads}),null);
});

test('all twenty existing Racing tracks preserve the same cleared facade',()=>{
 assert.equal(TRACKS.length,20);
 const first=lejLajFrontage(NEIGHBOURHOOD);
 assert.ok(first);
 for(const {id} of TRACKS){
  const track=makeTrack(id);
  assert.ok(track,id);
  assert.deepEqual(lejLajFrontage(NEIGHBOURHOOD,ribbonExclusion(track)),first,id);
 }
});

test('the mounted frontage alone replaces decorative masonry on its wall', async()=>{
 const {quarterFacadeParts}=await import('./quarterCore.mjs');
 const span={a:[861.94,240.92],b:[861.2,229.99],ux:-.06755,uz:-.99772,nx:-.99772,nz:.06755,length:10.955};
 const standIn={id:'728217060',seed:0,kind:'retail',h:3.2,edges:[span]};
 assert.ok(quarterFacadeParts(standIn).length>0);
 assert.deepEqual(quarterFacadeParts(standIn,true),[]);
 assert.ok(quarterFacadeParts({...standIn,id:'548100908'},true).length>0);
});
