import assert from 'node:assert/strict';
import test from 'node:test';
import clipping from 'polygon-clipping';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {roadRing,staticRoadBends} from '../tirana-environment/roadSurfaceCore.mjs';
import {bounds,distance,inside,spatialIndex} from './placementCore.mjs';
import {CITY_COMPLETION} from './data.mjs';
import {signMount,POST_OFFSET,POST_RADIUS} from './signMount.mjs';

function touches({p,holes=[]},x,z,r){
 return inside(x,z,p,holes)||[p,...holes].some(ring=>
  ring.some((a,i)=>distance([x,z],a,ring[(i+1)%ring.length])<=r));
}

function rectangle({x,z,yaw},halfWidth,back,front){
 const c=Math.cos(yaw),s=Math.sin(yaw);
 return [[-halfWidth,back],[halfWidth,back],[halfWidth,front],[-halfWidth,front]]
  .map(([u,v])=>[x+c*u+s*v,z-s*u+c*v]);
}

test('mapped sign feet clear joined asphalt and all sign faces and supports clear ground-level walls',()=>{
 const bends=staticRoadBends(WORLD.roads);
 const roads=WORLD.roads.filter(r=>!r.bridge&&!r.walk&&!r.cycle&&!r.tunnel&&!Number(r.layer??r.tags?.layer??0))
  .map(r=>({p:roadRing(r,r.w,.06,bends)})).filter(r=>r.p);
 const walls=WORLD.buildings.filter(b=>b.p&&!(b.minHeight>0||b.minY>0));
 const nearby=spatialIndex([...roads,...walls],b=>bounds(b.p),32);
 const asphalt=new Set(roads);
 let small=0,boards=0,adjusted=0;
 for(const source of CITY_COMPLETION.fixtures){
  const f=signMount(source);
  if(!['stop','give_way','speed','parking','direction'].includes(f.kind))continue;
  const {x,z,yaw,id}=f;
  const masks=nearby(x,z,2);
  const overlaps=(b,ring)=>clipping.intersection([ring],[b.p,...(b.holes??[])]).length>0;
  const wide=f.kind==='direction';
  if(wide){
   boards++;
   for(const t of [-POST_OFFSET,POST_OFFSET]){
    const px=x+t*Math.cos(yaw),pz=z-t*Math.sin(yaw);
    assert.ok(!masks.some(b=>touches(b,px,pz,POST_RADIUS)),id+' support '+t);
   }
  }else{
   small++;
   // A circle of radius 12 cm misses rotated corners of a square plinth.
   const foot=rectangle(f,.12,-.12,.12);
   assert.ok(!masks.some(b=>touches(b,x,z,.17)&&overlaps(b,foot)),id+' plinth');
  }
  // Also protect the full atlas plane around the printed sign.
  const face=wide?rectangle(f,1.65,.06,.085):rectangle(f,.39,.05,.065);
  const againstWall=b=>!asphalt.has(b)&&touches(b,x,z,wide?1.66:.40)&&overlaps(b,face);
  assert.ok(!masks.some(againstWall),id+' board against wall');
  if(f===source)continue;
  adjusted++;
  assert.equal(f.point,source.point);
  assert.ok(Math.hypot(x-source.x,z-source.z)<.47,id);
  assert.equal(signMount(f),f);
 }
 assert.deepEqual({small,boards,adjusted},{small:931,boards:78,adjusted:16});
});
