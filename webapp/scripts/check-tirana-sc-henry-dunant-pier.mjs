
import assert from 'node:assert/strict';
import clipping from 'polygon-clipping';
import {WORLD as racing} from '../src/games/tiranastreets/shared/world.mjs';
import {WORLD as streets} from '../src/games/tiranastreets-november/shared/world.mjs';
import {groundHeight} from '../src/games/tirana-east/terrainCore.mjs';
import {TRACKS,makeTrack} from '../src/games/kartroyale/simulation.mjs';
import {ribbonExclusion,segmentDistance} from '../src/games/tirana-street-detail/roadDetailCore.mjs';
import {insideRing} from '../src/games/tirana-environment/surfaceCore.mjs';
import {createScHenryDunantPier,scHenryDunantFootprint} from '../src/games/tirana-environment/scHenryDunantPier.mjs';
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const strictSeparation=(a,b,c,d)=>Math.max(a[0],b[0])<Math.min(c[0],d[0])||Math.max(c[0],d[0])<Math.min(a[0],b[0])||Math.max(a[1],b[1])<Math.min(c[1],d[1])||Math.max(c[1],d[1])<Math.min(a[1],b[1]);
const dseg=(a,b,c,d)=>{
 if(!strictSeparation(a,b,c,d)&&cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)return 0;
 return Math.min(segmentDistance(...a,c,d),segmentDistance(...b,c,d),segmentDistance(...c,a,b),segmentDistance(...d,a,b));
};
const edges=p=>p.map((a,i)=>[a,p[(i+1)%p.length]]);
const area=p=>Math.abs(edges(p).reduce((s,[a,b])=>s+a[0]*b[1]-a[1]*b[0],0))/2;
const close=p=>[...p,p[0]];
const polygonGap=(p,b)=>{
 if(p.some(q=>insideRing(q,b))||b.some(q=>insideRing(q,p)))return 0;
 return Math.min(...edges(p).flatMap(([a,v])=>edges(b).map(([c,d])=>dseg(a,v,c,d))));
};
const p=scHenryDunantFootprint();
assert.equal(p.length,6);
assert.ok(p.every(([x,z])=>x>=-1400&&x<700&&z>=400));
const rmin=reportRoad(streets,p), rmin2=reportRoad(racing,p);assert.equal(rmin,rmin2);
function reportRoad(w,p){
 let min=Infinity, buildings=0, checks=0;
 const x0=Math.min(...p.map(q=>q[0])),x1=Math.max(...p.map(q=>q[0])),z0=Math.min(...p.map(q=>q[1])),z1=Math.max(...p.map(q=>q[1]));
 for(const r of w.roads){
  const w2=r.w/2;
  if(Math.max(r.a[0],r.b[0])+w2<x0-4||Math.min(r.a[0],r.b[0])-w2>x1+4||Math.max(r.a[1],r.b[1])+w2<z0-4||Math.min(r.a[1],r.b[1])-w2>z1+4)continue;
  const d=insideRing(r.a,p)||insideRing(r.b,p)?0:Math.min(...edges(p).map(([a,b])=>dseg(a,b,r.a,r.b)));
  min=Math.min(min,d-w2);checks++;
 }
 for(const b of w.buildings){
  if(!b.p?.length||b.p.every(q=>q[0]<x0-4)||b.p.every(q=>q[0]>x1+4)||b.p.every(q=>q[1]<z0-4)||b.p.every(q=>q[1]>z1+4))continue;
  assert.ok(polygonGap(p,b.p)>.01);buildings++;
 }
 const lake=w.waterAreas.find(q=>q.id==='way/249196321');
 const wet=clipping.intersection([close(p)],lake.polygons.map(a=>[close(a.outer),...(a.holes??[]).map(close)])).reduce((sum,a)=>sum+area(a[0])-a.slice(1).reduce((n,h)=>n+area(h),0),0);
 assert.ok(wet>=0&&wet<.25, 'retained shoreline nearly excludes this mapped deck; review if it shifts');assert.ok(min>.25);
 assert.ok(p.every(([x,z])=>groundHeight(x,z)===0));
 console.log({roadGap:min,roadsNearChecked:checks,buildingsNearChecked:buildings,deckArea:area(p),wetArea:wet,shoreArea:area(p)-wet});
 return min;
}
const centroid=p.reduce(([x,z],[u,v])=>[x+u/p.length,z+v/p.length],[0,0]);
const radius=Math.max(...p.map(q=>Math.hypot(q[0]-centroid[0],q[1]-centroid[1])));
for(const item of TRACKS){ const track=makeTrack(item.id);assert.ok(!ribbonExclusion(track)(...centroid,radius+.3),item.id);}
assert.equal(TRACKS.length,20);
const mesh=createScHenryDunantPier();let triangles=0;for(const m of mesh.children){
 const g=m.geometry,a=g.getAttribute('position');
 triangles+=(g.index?.count??a.count)/3;
 for(let i=0;i<a.count;i++){
 const x=a.getX(i)+mesh.position.x,z=a.getZ(i)+mesh.position.z;
 const point=[x,z];
 assert.ok(insideRing(point,p)||edges(p).some(([a,b])=>segmentDistance(...point,a,b)<1e-4));
 }
 g.dispose();m.material.dispose();
}
assert.equal(mesh.children.length,2);assert.ok(triangles<420);
console.log(JSON.stringify({raceTracks:TRACKS.length, envelopingRadius:radius, meshes:mesh.children.length, triangles}));
