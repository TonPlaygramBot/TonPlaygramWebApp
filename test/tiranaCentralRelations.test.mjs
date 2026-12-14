import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {centralRelationData} from '../webapp/scripts/tirana/centralRelations.mjs';
import {CENTRAL_RELATION_SHELLS as restored} from '../webapp/src/games/tirana-city-source/centralRelationShells.mjs';
import {drives,shells} from '../webapp/src/games/tirana-city-source/centralRelationData.mjs';
import {WORLD as streets,collisionSolids as common} from '../webapp/src/games/tiranastreets/shared/engine.mjs';
import {WORLD as november,collisionSolids as winter} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {URBAN_RACE_ROUTES} from '../webapp/src/games/kartroyale/urban-race-routes.mjs';
import {WORLD as archive} from '../webapp/src/games/tiranastreets/shared/centralWorld.mjs';
import {footprintDistance} from '../webapp/src/games/tiranastreets/shared/architecture.mjs';
import {CANOPY_TREES} from '../webapp/src/games/tirana-street-life/canopyRegistry.mjs';
import {roadRing,signedArea,bounds} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

const clip=createRequire(new URL('../webapp/package.json',import.meta.url))('polygon-clipping');
const shape=b=>[b.p,...b.holes??[]];
const area=rings=>rings.reduce((sum,ring,i)=>sum+(i?-1:1)*Math.abs(signedArea(ring)),0);
const overlaps=(a,b)=>a[0]<b[2]&&a[1]<b[3]&&a[2]>b[0]&&a[3]>b[1];
function intersection(a,b){
 return clip.intersection(a,b).reduce((sum,polygon)=>sum+area(polygon),0);
}

test('the archived relation members reproduce the approved low wings, retail and RTSH outlines',()=>{
 assert.deepEqual(centralRelationData(),{drives,shells});
 assert.deepEqual(restored.map(b=>[b.id,b.levels,b.h,b.holes.length]),[
  ['relation/9472591',1,3.2,1],['relation/9472592',1,3.2,1],
  ['relation/6786177',1,3.2,0],['relation/12011047',4,12.8,1]
 ]);
 for(const b of restored){
  assert.equal(b.heightSource,'building:levels');
  assert.equal(String(b.levels),b.tags['building:levels']);
  assert.equal(b.tags.height,undefined);
  for(const hole of b.holes){
   assert.ok(Math.abs(signedArea(hole))>100);
   assert.ok(Math.abs(intersection([hole],[b.p])-Math.abs(signedArea(hole)))<1e-5);
  }
 }
});

test('one shell per world and collision layer, accessible open courtyards and no stale member solids',()=>{
 for(const rows of [streets.buildings,november.buildings,racing.buildings,common,winter]){
  for(const b of restored){
   const same=rows.filter(r=>r.id===b.id||b.sourceWays.includes(Number(r.id)));
   assert.equal(same.length,1,b.id);
   assert.deepEqual(shape(same[0]),shape(b));
   assert.equal(same[0].h,b.h);
  }
 }
 for(const world of [streets,november,racing])assert.deepEqual(world.roads.slice(0,archive.roads.length),archive.roads);
 for(const [id,x,z] of [[9472591,236,-242],[9472592,256,-196],[12011047,392,699]]){
  const b=restored.find(r=>r.id==='relation/'+id);
  assert.equal(footprintDistance(x,z,b.p),0);
  assert.ok(footprintDistance(x,z,b.p,b.holes)>1);
 }
});

test('restored shells leave roads, footways, protected land, trees, earlier buildings and race routes clear',()=>{
 for(const b of restored){
  const box=bounds(b.p);
  const check=(label,rings)=>{
   if(!rings[0]||!overlaps(box,bounds(rings[0])))return;
   assert.ok(intersection(shape(b),rings)<1e-6,b.id+' crosses '+label);
  };
  for(const road of streets.roads){
   if(road.tunnel||road.bridge)continue;
   check('street '+road.a,[roadRing(road,road.w+.04,.1)]);
  }
  for(const other of streets.buildings)if(other.id!==b.id)check(other.id,shape(other));
  for(const ring of [...streets.parks,...streets.areas,...streets.water.filter(Array.isArray)])check('surface',[ring]);
  for(const lake of streets.waterAreas)for(const {outer,holes} of lake.polygons)check('lake',[outer,...holes??[]]);
  for(const tree of CANOPY_TREES)assert.ok(footprintDistance(tree.x,tree.z,b.p,b.holes)>.3,tree.id);
  // A rectangular envelope enlarged at both ends contains the 15 m ribbon.
  for(const route of URBAN_RACE_ROUTES)route.points.forEach((a,i)=>{
   check(route.id,[roadRing({a,b:route.points[(i+1)%route.points.length],w:30},30,15)]);
  });
 }
});

test('only the two surveyed service alignments lose the overwide asphalt edge',()=>{
 let adjusted=0,removed=0;
 for(const road of archive.roads){
  const prior=roadRing({...road,name:'unrelated'}),next=roadRing(road);
  if(JSON.stringify(prior)===JSON.stringify(next))continue;
  assert.ok(drives.some(({points})=>points.some(([x,z],i)=>x===road.a[0]&&z===road.a[1]&&
   points[i+1]?.[0]===road.b[0]&&points[i+1]?.[1]===road.b[1])));
  assert.equal(road.w,6.2);
  assert.equal(next.filter(([x,z],i)=>prior[i][0]===x&&prior[i][1]===z).length,2);
  assert.deepEqual(roadRing({...road,walk:true}),prior);
  assert.deepEqual(roadRing({...road,bridge:true}),prior);
  assert.deepEqual(roadRing(road,10),roadRing({...road,name:'other'},10));
  adjusted++;
  for(const b of restored)removed+=intersection(shape(b),[prior]);
 }
 assert.equal(adjusted,7);
 assert.ok(removed>35&&removed<38,String(removed));
});
