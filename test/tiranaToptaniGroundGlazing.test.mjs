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

// Native Node regression: use the real active WORLD, actual source function,
// vendored project Three r164, and the existing facade wall geometry callback.
// No esbuild/bundler, DOM, WebGL, network, or full game renderer required.
function verifyToptaniGroundGlazing({T,WORLD,landmarkBuildings,REFERENCE_BUILDINGS,facadeEdges,landmarkSource,referenceSource}){
 const id='177186612',source=WORLD.buildings.filter(b=>b.id===id),retained=landmarkBuildings(WORLD).filter(b=>b.id===id);
 assert.equal(source.length,1);assert.equal(retained.length,1);
 const b=retained[0],profile=REFERENCE_BUILDINGS[id],height=b.visualHeightSource?b.h:profile.height??b.h;
 assert.strictEqual(b.p,source[0].p);assert.equal(height,36);assert.equal(profile.style,'toptani');
 const edges=facadeEdges(b.p),broad=edges.reduce((a,b)=>a.length>b.length?a:b);
 assert.equal(edges.length,33);assert.equal(T.REVISION,'164');
 // LandmarkDetails has type-only imports, one typed signature, one local
 // generic reducer and one readonly tuple cast; remove only those annotations.
 const compile=s=>new Function('T',s.slice(s.indexOf('export function landmarkDetails')).replace('export ','').replace(/function landmarkDetails\([^\n]+\{/,'function landmarkDetails(profile,edges,height,add,box,wall,centre){').replace('reduce<FacadeEdge|undefined>','reduce').replace(' as [number,number,number]','')+'\nreturn landmarkDetails;')(T);
 const fn=compile(landmarkSource),start=referenceSource.indexOf('      const wall=(e:FacadeEdge'),stop=referenceSource.indexOf('      const centre=',start);
 assert.ok(start>=0&&stop>start);
 const wallFactory=new Function('T','profile','box','add',referenceSource.slice(start,stop).replace('(e:FacadeEdge,color:number,u:number,y:number,w:number,h:number,d:number,offset=.04)','(e,color,u,y,w,h,d,offset=.04)')+'return wall;');
 const run=(p,includeShell=false)=>{
  const geometries=[],calls=[];
  const add=(color,g)=>{if(g.index){const o=g;g=g.toNonIndexed();o.dispose()}geometries.push({color,g})};
  const box=(c,x,y,z,w,h,d,yaw=0)=>{if(w<=0||h<=0||d<=0)return;add(c,new T.BoxGeometry(w,h,d).rotateY(yaw).translate(x,y,z))};
  const actualWall=wallFactory(T,p,box,add),wall=(...a)=>{calls.push(a);actualWall(...a)};
  if(includeShell){const shape=new T.Shape(b.p.map(v=>new T.Vector2(v[0],-v[1])));
   for(const hole of b.holes??[])shape.holes.push(new T.Path(hole.map(q=>new T.Vector2(q[0],-q[1]))));
   add(p.color,new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,steps:1}).rotateX(-Math.PI/2));}
  fn(p,edges,height,add,box,wall,{x:b.p.reduce((s,v)=>s+v[0],0)/b.p.length,z:b.p.reduce((s,v)=>s+v[1],0)/b.p.length});
  return {geometries,calls};
 };
 const actual=run(profile,true),target=x=>x[0]===broad&&x[3]-x[5]/2>=0&&x[3]+x[5]/2<=5.35+1e-8;
 const key=xs=>xs.map(x=>[edges.indexOf(x[0]),...x.slice(1)]);
 // Legacy non-target wall calls. This derives expected values from the
 // active retained footprint, rather than freezing geographic coordinates.
 const legacy=[];
 const white=profile.trim,glass=0x365867;
 for(const e of edges){
  legacy.push([e,white,e.length/2,height-.14,e.length,.28,.36,.09]);
  if(e.length<1)continue;
  for(let y=2;y<height-1;y+=6)for(let u=2.5;u<e.length;u+=5){
   const width=Math.min(4.4,e.length-(u-2.2)-.08),scale=width/4.4,centre=u-2.2+width/2;
   legacy.push([e,glass,centre,y+1.2,3.8*scale,4.3,.14,.15],
    [e,white,centre,y-.95,width,.23,.8,.4]);
   for(let i=0;i<3;i++)legacy.push([e,0xbac5c0,centre+(-1.4+i*1.25)*scale,y+1.2,.5*scale,4.3,.12,.29]);
  }
 }
 assert.deepEqual(key(actual.calls.filter(x=>!target(x))),key(legacy.filter(x=>!target(x))));
 const q=actual.calls.filter(target);
 assert.equal(legacy.filter(target).length,45);assert.equal(q.length,72);
 for(const x of q){
  assert.ok(x[2]-x[4]/2>=-1e-8&&x[2]+x[4]/2<=broad.length+1e-8);
  assert.ok(x[3]-x[5]/2>=0&&x[3]+x[5]/2<=5.35+1e-8);
  assert.ok(x[6]>0&&x[7]+x[6]/2<=.8+1e-8);
 }
 const panes=q.filter(v=>v[1]===glass),frames=q.filter(v=>v[1]===0xbac5c0);
 assert.equal(panes.length,9);assert.equal(frames.length,54);
 for(const p of panes){assert.ok(Math.abs(p[3]-2.85)<1e-9);assert.ok(Math.abs(p[5]-5)<1e-9);}
 for(let i=0;i<frames.length;i++)for(let j=i+1;j<frames.length;j++){
  const x=frames[i],y=frames[j],dx=Math.min(x[2]+x[4]/2,y[2]+y[4]/2)-Math.max(x[2]-x[4]/2,y[2]-y[4]/2),
   dy=Math.min(x[3]+x[5]/2,y[3]+y[5]/2)-Math.max(x[3]-x[5]/2,y[3]-y[5]/2);
  assert.ok(!(dx>1e-8&&dy>1e-8),'no coplanar trim overlap');
 }
 const summary=r=>({triangles:r.geometries.reduce((s,x)=>s+x.g.attributes.position.count/3,0),
  geometries:r.geometries.length,colors:new Set(r.geometries.map(x=>x.color)).size});
 assert.deepEqual(summary(actual),{triangles:8408,geometries:2041,colors:4});
 // Existing adjacent style code paths retain the exact baseline geometry
 // count/material count with the same controlled footprint. No extra
 // material key, mesh/draw batch, or renderer initialization is involved.
 for(const [style,expected] of [['plaza',{triangles:32796,geometries:5433,colors:2}],['teg',{triangles:2056,geometries:776,colors:4}]]){
  const r=run({style,site:style,trim:0xe8e6db,color:0xd7d4c8});
  assert.deepEqual(summary(r),expected);
  r.geometries.forEach(x=>x.g.dispose());
 }
 for(const {g} of actual.geometries){
  for(const n of ['position','normal','uv'])assert.ok(g.attributes[n].array.every(Number.isFinite),n);
  g.dispose();
 }
}
test('Toptani ground glazing touches only nine retained bays, with same batches and lower triangles',()=>{
 verifyToptaniGroundGlazing({T,WORLD,landmarkBuildings,REFERENCE_BUILDINGS,facadeEdges,landmarkSource,referenceSource});
});
