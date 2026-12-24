import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../webapp/public/vendor/three/build/three.module.js';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {landmarkBuildings} from '../webapp/src/games/tirana-city-source/landmarkCatalog.mjs';
import {REFERENCE_BUILDINGS} from '../webapp/src/games/tirana-city-source/profiles.mjs';
import {facadeEdges} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
const landmarkSource=readFileSync(new URL('../webapp/src/games/tirana-city-source/LandmarkDetails.ts',import.meta.url),'utf8');
const referenceSource=readFileSync(new URL('../webapp/src/games/tirana-city-source/ReferenceFacades.ts',import.meta.url),'utf8');

// Actual retained geometry and Three.js r164, no WebGL or DOM. The test
// covers only exterior geometry: no access/door/route/collision assumptions.
function verifyPlazaUpperFacets({T,WORLD,landmarkBuildings,REFERENCE_BUILDINGS,facadeEdges,landmarkSource,referenceSource}){
 const id='469424840',source=WORLD.buildings.filter(b=>b.id===id),retained=landmarkBuildings(WORLD).filter(b=>b.id===id);
 assert.equal(source.length,1);assert.equal(retained.length,1);
 const b=retained[0],profile=REFERENCE_BUILDINGS[id],height=b.visualHeightSource?b.h:profile.height??b.h;
 assert.strictEqual(b.p,source[0].p);assert.equal(height,85);assert.equal(profile.style,'plaza');
 const edges=facadeEdges(b.p);assert.equal(edges.length,5);assert.equal(T.REVISION,'164');
 const compile=s=>new Function('T',s.slice(s.indexOf('export function landmarkDetails')).replace('export ','').replace(/function landmarkDetails\([^\n]+\{/,'function landmarkDetails(profile,edges,height,add,box,wall,centre){').replace('reduce<FacadeEdge|undefined>','reduce').replace(' as [number,number,number]','')+'\nreturn landmarkDetails;')(T);
 const fn=compile(landmarkSource),start=referenceSource.indexOf('      const wall=(e:FacadeEdge'),stop=referenceSource.indexOf('      const centre=',start);
 assert.ok(start>=0&&stop>start);
 const wallFactory=new Function('T','profile','box','add',referenceSource.slice(start,stop).replace('(e:FacadeEdge,color:number,u:number,y:number,w:number,h:number,d:number,offset=.04)','(e,color,u,y,w,h,d,offset=.04)')+'return wall;');
 function run(p,shell=false){
  let gs=[],calls=[],direct=[],inWall=false;const add=(color,g)=>{let type=g.type;if(g.index){const original=g;g=g.toNonIndexed();original.dispose()}const record={color,g,type};gs.push(record);if(!inWall)direct.push(record)};
  const box=(color,x,y,z,w,h,d,yaw=0)=>{if(w>0&&h>0&&d>0)add(color,new T.BoxGeometry(w,h,d).rotateY(yaw).translate(x,y,z))};
  const wt=wallFactory(T,p,box,add),wall=(...a)=>{calls.push(a);inWall=true;wt(...a);inWall=false};
  if(shell){const shape=new T.Shape(b.p.map(p=>new T.Vector2(p[0],-p[1])));for(const hole of b.holes??[])shape.holes.push(new T.Path(hole.map(p=>new T.Vector2(p[0],-p[1]))));add(p.color,new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,steps:1}).rotateX(-Math.PI/2))}
  fn(p,edges,height,add,box,wall,{x:b.p.reduce((s,p)=>s+p[0],0)/b.p.length,z:b.p.reduce((s,p)=>s+p[1],0)/b.p.length});return {gs,calls,direct};
 }
 const current=run(profile,true),white=profile.trim,glass=0x365867;
 const target=x=>x[0].length>=4&&x[3]>4&&x[3]<84.79,key=xs=>xs.map(x=>[edges.indexOf(x[0]),...x.slice(1)]);
 const legacy=[];
 for(const e of edges){
  legacy.push([e,white,e.length/2,height-.14,e.length,.28,.36,.09]);if(e.length<1)continue;
  const floor=3.4,count=Math.max(1,Math.floor(e.length/2.8));
  for(let y=1.8;y<height-.9;y+=floor)for(let i=0;i<count;i++){
   const u=(i+.5)*e.length/count,w=Math.min(1.85,e.length/count-.45);if(w<.3)continue;
   legacy.push([e,white,u,y,w+.28,2.1,.15,.13],[e,glass,u,y,w,1.85,.08,.24],
    [e,white,u,y,.065,1.85,.1,.29],[e,white,u-w/2-.26,y,.34,3.4,.62,.4],
    [e,white,u,y-1.15,w+.65,.7,.65,.4]);
  }
 }
 // Ground-floor, roof trim and short-edge wall calls are unchanged.
 assert.deepEqual(key(current.calls.filter(x=>!target(x))),key(legacy.filter(x=>!target(x))));
 const panels=current.direct.filter(x=>x.color===white),regions=[];
 assert.equal(panels.length,744);
 assert.equal(current.calls.filter(x=>x[1]===glass&&target(x)).length,744);
 for(const {g} of panels){
  const arr=g.attributes.position.array;let ymin=Infinity,ymax=-Infinity;
  for(let i=1;i<arr.length;i+=3){ymin=Math.min(ymin,arr[i]);ymax=Math.max(ymax,arr[i])}
  assert.ok(ymin>=3.55&&ymax<=84.711&&ymax-ymin>0,'upper-only panel');
  const fit=edges.filter(edge=>{
   if(edge.length<4)return false;
   for(let i=0;i<arr.length;i+=3){let x=arr[i]-edge.a[0],z=arr[i+2]-edge.a[1],u=x*edge.ux+z*edge.uz,d=x*edge.nx+z*edge.nz;
    if(u<.518||u>edge.length-.518||d<.078||d>.692)return false}
   return true;
  });
  assert.equal(fit.length,1,'within one retained edge and existing relief envelope');
  let poly=[];for(let i=0;i<arr.length;i+=3){if(Math.abs(arr[i+1]-ymin)>1e-4)continue;
   const v=[arr[i],arr[i+2]];if(!poly.some(q=>Math.hypot(v[0]-q[0],v[1]-q[1])<1e-4))poly.push(v)}
  assert.equal(poly.length,4,'quad prism');const c=poly.reduce((s,p)=>[s[0]+p[0]/4,s[1]+p[1]/4],[0,0]);
  poly.sort((a,b)=>Math.atan2(a[1]-c[1],a[0]-c[0])-Math.atan2(b[1]-c[1],b[0]-c[0]));regions.push({ymin,poly});
 }
 function intersects(a,b){
  for(const p of [a,b])for(let i=0;i<p.length;i++){const x=p[i],y=p[(i+1)%p.length],axis=[y[1]-x[1],x[0]-y[0]],L=Math.hypot(...axis);axis[0]/=L;axis[1]/=L;
   const u=a.map(q=>q[0]*axis[0]+q[1]*axis[1]),v=b.map(q=>q[0]*axis[0]+q[1]*axis[1]);
   if(Math.min(...u)>=Math.max(...v)-1e-5||Math.min(...v)>=Math.max(...u)-1e-5)return false}
  return true;
 }
 for(let i=0;i<regions.length;i++)for(let j=i+1;j<regions.length;j++)if(Math.abs(regions[i].ymin-regions[j].ymin)<.01)
  assert.ok(!intersects(regions[i].poly,regions[j].poly),'no same-row upper panel overlap');
 const summary=r=>({batches:new Set(r.gs.map(v=>v.color)).size,triangles:r.gs.reduce((s,v)=>s+v.g.attributes.position.count/3,0),geometries:r.gs.length});
 assert.deepEqual(summary(current),{batches:3,triangles:13240,geometries:2448});
 // Fixed current-source control counts on the same footprint. The detached
 // baseline/candidate proof separately compares every non-target vertex.
 for(const [style,expected] of Object.entries({toptani:{batches:3,triangles:6756,geometries:1703},teg:{batches:4,triangles:1134,geometries:455},grand:{batches:5,triangles:17908,geometries:5699}})){
  const r=run({style,site:style,color:profile.color,trim:profile.trim});assert.deepEqual(summary(r),expected);r.gs.forEach(x=>x.g.dispose());
 }
 for(const {g} of current.gs){for(const attr of ['position','normal','uv'])assert.ok(g.attributes[attr].array.every(Number.isFinite),attr);g.dispose();}
}
test('Plaza upper faceted skin retains shell, ground, batches and fitted cells',()=>{
 verifyPlazaUpperFacets({T,WORLD,landmarkBuildings,REFERENCE_BUILDINGS,facadeEdges,landmarkSource,referenceSource});
});
