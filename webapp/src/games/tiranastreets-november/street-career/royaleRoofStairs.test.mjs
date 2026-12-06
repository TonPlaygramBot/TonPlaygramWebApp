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
