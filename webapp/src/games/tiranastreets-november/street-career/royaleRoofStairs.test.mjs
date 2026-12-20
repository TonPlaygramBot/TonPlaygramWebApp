import test from 'node:test';
import assert from 'node:assert/strict';
import {StreetWorld} from './spatialCore.mjs';

function walkCentre(world,from,to){
 const p={...from};
 const len=Math.hypot(to.x-from.x,to.z-from.z);
 const count=Math.ceil(len/.085);
 for(let i=0;i<count;i++){
  const dx=(to.x-from.x)/count,dz=(to.z-from.z)/count;
  world.move(p,dx,dz,1.78);
  p.y=world.surface(p.x,p.z,p.y+.28);
 }
 assert.ok(Math.hypot(p.x-to.x,p.z-to.z)<.10);
 assert.ok(Math.abs(p.y-to.y)<.04);
}
test('real city capsule can ascend and descend all eight pre-existing fictional Royale stairs; Career stays unchanged',()=>{
 const royale=new StreetWorld(undefined,true,'royale-local-3d');
 const street=new StreetWorld();
 assert.equal(street.royaleRoofStairs.length,0);
 const legacy=royale.royaleRoofStairs.filter(r=>r.solids.length===r.treads.length);
 assert.equal(legacy.length,8);
 for(const r of legacy){
  assert.ok(r.roof.y-r.start.y>=4&&r.roof.y-r.start.y<11);
  assert.ok(r.treads.length>=20);
  assert.ok(r.treads.every((t,i)=>i===0||t.y-r.treads[i-1].y<=.191));
  walkCentre(royale,r.start,r.roof);
  walkCentre(royale,r.roof,r.start);
  const mid=r.treads[Math.floor(r.treads.length/2)];
  assert.ok(royale.surface(mid.x,mid.z)>street.surface(mid.x,mid.z)+2);
 }
});

test('the same five low residential shells accept a walking round trip in Career and Royale',async()=>{
 const {WORLD,insidePolygon}=await import('../shared/engine.mjs');
 const {mappedHouseRoof}=await import('../../tirana-east/housingCore.mjs');
 const {buildResidentialRoofStairs}=await import('./royaleRoofStairs.mjs');
 const {groundHeight}=await import('../../tirana-east/terrainCore.mjs');
 const solo=new StreetWorld(undefined,true,'solo');
 const match=new StreetWorld(undefined,true,'royale-local-3d');
 assert.equal(solo.royaleRoofStairs.length,0);
 assert.equal(solo.residentialRoofStairs.length,5);
 assert.equal(new StreetWorld([],false,'solo').residentialRoofStairs.length,0);
 assert.deepEqual(match.residentialRoofStairs,solo.residentialRoofStairs);
 const levels=[];
 for(const r of solo.residentialRoofStairs){
  const b=WORLD.buildings.find(o=>String(o.id)===r.buildingId);
  assert.equal(b.sourceId,r.buildingId);
  assert.ok(['house','detached'].includes(b.tags.building));
  assert.equal(+b.tags['building:levels'],b.levels);
  assert.equal(mappedHouseRoof(b),null,'exclude houses with a pitched cap');
  assert.ok(!b.roofShape||b.roofShape==='flat');
  assert.ok(insidePolygon(r.roof.x,r.roof.z,b.p));
  assert.ok(match.royaleRoofStairs.includes(r));
  levels.push(b.levels);
  for(const world of [solo,match]){
   const path=r.turn?[r.start,r.turn,r.roof]:[r.start,r.roof];
   for(const q of path)assert.ok(world.clearance(q,1.78),r.id);
   for(let i=1;i<path.length;i++)walkCentre(world,path[i-1],path[i]);
   for(let i=path.length-1;i>0;i--)walkCentre(world,path[i],path[i-1]);
   assert.equal(world.nearby(r.start.x,r.start.z).filter(q=>q.id===r.solids[0].id).length,1);
  }
 }
 assert.deepEqual(levels.sort(),[1,1,1,2,2]);
 // Removing an actual height tag must never let a one-floor estimate qualify.
 const buildings=solo.residentialRoofStairs.map(({buildingId},i)=>{
  const b=WORLD.buildings.find(o=>String(o.id)===buildingId);
  if(i===0)return {...b,roofShape:'hipped'};
  if(i===1)return {...b,tags:{...b.tags,'building:levels':undefined}};
  if(i===2)return {...b,tags:{...b.tags,building:'yes'}};
  if(i===3)return {...b,part:true};
  return {...b,minHeight:3};
 });
 const empty=buildResidentialRoofStairs({buildings,roads:[]},new StreetWorld([],false),
  {ground:groundHeight,inside:insidePolygon});
 assert.deepEqual(empty,[]);
});

test('all five selectable flights auto-release and glide to the walkable stair foot without steering',async()=>{
 const {TERRACE_STREETS}=await import('./royaleRoofStairs.mjs');
 const {createRoyaleInsertion,advanceRoyaleInsertion,releaseRoyaleInsertion,stepRoyaleGlide,
  royaleDropUv,royaleDropPoint,ROYALE_ORBIT}=await import('../battle-royale/royaleInsertion.mjs');
 const world=new StreetWorld(undefined,true,'royale-local-3d');
 assert.equal(createRoyaleInsertion(world,'invalid'),null);
 assert.equal(createRoyaleInsertion(world).orbit,ROYALE_ORBIT);
 assert.equal(TERRACE_STREETS.length,5);
 for(const {id,street} of TERRACE_STREETS){
  const flight=createRoyaleInsertion(world,id);
  const {start}=world.residentialRoofStairs.find(r=>r.buildingId===id);
  const uv=royaleDropUv(start.x,start.z,flight.orbit);
  const pin=royaleDropPoint(...uv,flight.orbit);
  assert.ok(Math.hypot(pin.x-start.x,pin.z-start.z)<.001);
  let shot;
  for(let i=0;i<340&&!shot?.autoJump;i++)shot=advanceRoyaleInsertion(flight,.1);
  assert.ok(shot.autoJump&&shot.canJump&&shot.orbit===flight.orbit,street);
  const sim={player:{},body:{},access:{execute(){this.parachute.open=true;return true;}}};
  assert.ok(releaseRoyaleInsertion(flight,sim),street);
  for(let i=0;i<1500&&!sim.body.grounded;i++)
    stepRoyaleGlide(sim.player,sim.body,sim.access.parachute,{x:0,y:0},world,1.78,1/30);
  assert.ok(sim.body.grounded&&Math.hypot(sim.player.x-start.x,sim.player.z-start.z,sim.body.y-start.y)<.05,street);
 }
});
