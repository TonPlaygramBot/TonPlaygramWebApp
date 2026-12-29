import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {squareCivicCastPlan,squareCastBudget,squareCastAllowed,squareCastAnchors,squareCastSelection} from '../webapp/src/games/tiranastreets-november/street-career/city/squareCivicCastPolicy.mjs';
import {guestVisit} from '../webapp/src/games/tiranastreets-november/street-career/city/venueGuestPolicy.mjs';
const groups=squareCivicCastPlan(WORLD);
test('actual current Career render map fits all cast identities and their established pairs',()=>{
 assert.equal(groups.length,13);
 assert.deepEqual(groups,squareCivicCastPlan(WORLD));
 const ids=groups.flatMap(g=>guestVisit(g.seed).map(a=>a.id));
 assert.equal(ids.length,16);assert.equal(new Set(ids).size,16);
 for(const g of groups)assert.equal(g.anchors.length,guestVisit(g.seed).length);
 const positions=groups.flatMap(g=>g.anchors);
 for(let i=0;i<positions.length;i++) for(let j=i+1;j<positions.length;j++)
  assert.ok(Math.hypot(positions[i].x-positions[j].x,positions[i].z-positions[j].z)>2);
 assert.equal(squareCivicCastPlan({...WORLD,areas:[]}).length,0);
 assert.equal(squareCivicCastPlan(WORLD,()=>false).length,0);
});
test('all 13 groups become nearest, no repeats or partial pairs, with both device budgets',()=>{
 for(const budget of [2,4])for(const g of groups){
  const visible=squareCastSelection(groups,g.center,budget);
  assert.equal(visible[0].id,g.id);
  assert.ok(visible.reduce((n,g)=>n+g.anchors.length,0)<=budget);
  assert.equal(new Set(visible.map(g=>g.id)).size,visible.length);
 }
 assert.deepEqual(squareCastSelection(groups,{x:5000,z:5000},4),[]);
 assert.deepEqual(squareCastSelection(groups,groups[0].center,0),[]);
});
test('mobile resource cap and safe admission, unknown memory gets two actors at most',()=>{
 assert.equal(squareCastBudget({quality:'balanced',cores:4}),2);
 assert.equal(squareCastBudget({quality:'high',cores:8,memory:8}),4);
 for(const args of [{quality:'battery',cores:8,memory:8},{quality:'high',cores:8,memory:8,saveData:true},{quality:'balanced',cores:2},{quality:'high',cores:8,memory:2}])assert.equal(squareCastBudget(args),0);
 const good={budget:2,active:true,hidden:false,solo:true,paused:false,freeRoam:true,player:{health:100,weapon:'punch',wanted:0},nearDist:10,calm:true};
 assert.equal(squareCastAllowed(good),true);
 for(const [key,value] of Object.entries({budget:0,active:false,hidden:true,solo:false,paused:true,freeRoam:false,calm:false,nearDist:24}))assert.equal(squareCastAllowed({...good,[key]:value}),false);
 for(const data of [{health:0},{wanted:1},{weapon:'other'},{carId:'car'},{aircraftId:'plane'},{input:{fire:true}},{arrest:{}}])assert.equal(squareCastAllowed({...good,player:{...good.player,...data}}),false);
});
test('ground and occupancy rejection is atomic for paired members',()=>{
 const g=groups.find(g=>g.anchors.length===2);
 const w={surface:()=>.1,clearance:()=>true};
 assert.equal(squareCastAnchors(g,w,()=>0,()=>true).length,2);
 assert.equal(squareCastAnchors(g,{...w,surface:()=>2},()=>0,()=>true),null);
 assert.equal(squareCastAnchors(g,w,()=>0,p=>p.x!==g.anchors[1].x),null);
 assert.equal(squareCastAnchors(g,{...w,clearance:p=>p.x!==g.anchors[1].x},()=>0,()=>true),null);
});

test('all 16 placements use the real Career surface and collision world',async()=>{
 const {StreetWorld}=await import('../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs');
 const {groundHeight}=await import('../webapp/src/games/tirana-east/terrainCore.mjs');
 const w=new StreetWorld(undefined,true,'solo');
 const plan=squareCivicCastPlan(WORLD,a=>!!squareCastAnchors({anchors:[a]},w,groundHeight,()=>true));
 assert.equal(plan.length,13);
 const valid=plan.map(slot=>squareCastAnchors(slot,w,groundHeight,()=>true));
 assert.ok(valid.every(Boolean));assert.equal(valid.flat().length,16);
});
