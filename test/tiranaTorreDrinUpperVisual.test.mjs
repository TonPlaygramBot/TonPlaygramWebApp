import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../webapp/public/vendor/three/build/three.module.js';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {REFERENCE_BUILDINGS} from '../webapp/src/games/tirana-city-source/profiles.mjs';
import {INSTITUTION_BUILDING_IDS} from '../webapp/src/games/tirana-city-source/registry.mjs';
import {LANDMARK_REPLACED_IDS} from '../webapp/src/games/tirana-city-source/landmarkCatalog.mjs';
import {AGED_HOUSING_IDS} from '../webapp/src/games/tirana-city-source/housingRegistry.mjs';
import {ECONOMY_BUILDING_IDS} from '../webapp/src/games/tiranastreets-november/street-career/cityEconomyDefinitions.mjs';
import {facadeEdges} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {upperWindowCentres} from '../webapp/src/games/tirana-city-source/centralStoreys.mjs';
import {isTorreDrinExterior,tintTorreDrinWalls,torreDrinUpperPanes} from '../webapp/src/games/tiranastreets-november/torreDrinUpperVisual.mjs';
const host=readFileSync(new URL('../webapp/src/games/tiranastreets-november/cityBaseRenderer.ts',import.meta.url),'utf8');

function verifyDrinUpper({T,WORLD,REFERENCE_BUILDINGS,INSTITUTION_BUILDING_IDS,LANDMARK_REPLACED_IDS,AGED_HOUSING_IDS,ECONOMY_BUILDING_IDS,facadeEdges,upperWindowCentres,isTorreDrinExterior,tintTorreDrinWalls,torreDrinUpperPanes,host}){
 const id='470177360',rows=WORLD.buildings.filter(b=>String(b.id)===id);
 assert.equal(rows.length,1);const b=rows[0];
 assert.ok(isTorreDrinExterior(b));
 // Verify the existing model remains owned by the full mapped central shell,
 // not a scaled decorative block or a new registry/profile. No place names,
 // locations or access paths are read by this appearance-only helper.
 assert.ok(INSTITUTION_BUILDING_IDS.has(id));
 assert.ok(!REFERENCE_BUILDINGS[id]&&!LANDMARK_REPLACED_IDS.has(id)&&!AGED_HOUSING_IDS.has(id)&&!ECONOMY_BUILDING_IDS.has(id));
 assert.match(host,/const drinExterior=!dedicated&&isTorreDrinExterior\(b\)/);
 assert.match(host,/if\(drinExterior\)tintTorreDrinWalls\(b,geo\)/);
 assert.match(host,/const drin=drinExterior\?torreDrinUpperPanes\(THREE,b,facadeEdges\(b.p\),centres\):null/);
 assert.match(host,/if\(drin\)windowGeos.push\(drin.geometry\)/);
 assert.match(host,/const ribbonCentres=drin\?\.lowerCentres\?\?centres/);
 assert.match(host,/for \(const y of ribbonCentres\)/);
 const shape=new T.Shape(b.p.map(p=>new T.Vector2(p[0],-p[1])));
 const shell=new T.ExtrudeGeometry(shape,{depth:b.h,bevelEnabled:false,steps:1}).rotateX(-Math.PI/2);
 const pos=shell.attributes.position,normal=shell.attributes.normal,uv=shell.attributes.uv;
 for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),nx=normal.getX(i),ny=normal.getY(i);
  uv.setXY(i,(Math.abs(nx)>.5?z:x)/5,Math.abs(ny)>.5?z/5:y/5)}
 shell.setAttribute('color',new T.Uint8BufferAttribute(new Uint8Array(normal.count*3).fill(255),3,true));
 const original=shell.clone();assert.ok(tintTorreDrinWalls(b,shell));
 for(const attr of ['position','normal','uv']){const a=original.attributes[attr].array,z=shell.attributes[attr].array;assert.ok(a.length===z.length&&a.every((v,i)=>v===z[i]),attr+' unchanged');}
 for(let i=0;i<normal.count;i++){
  const c=shell.attributes.color.array.slice(i*3,i*3+3);
  if(Math.abs(normal.getY(i))>.5)assert.ok(c.every(x=>x===255),'roof unchanged');
  else assert.ok(c[0]===252&&c[1]===209&&c[2]===166,'wall color only');
 }
 const edges=facadeEdges(b.p),centres=upperWindowCentres(b,4,b.h-1,3.3),candidate=torreDrinUpperPanes(T,b,edges,centres);
 assert.ok(candidate);assert.deepEqual(candidate.lowerCentres,centres.filter(y=>y<=b.h*.48));
 function legacy(ys){const gs=[];for(let i=0;i<b.p.length;i++){const a=b.p[i],c=b.p[(i+1)%b.p.length],dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz);if(length<6||length>120)continue;
  for(const y of ys){const g=new T.BoxGeometry(Math.max(1,length-2),1.25,.16);
   g.setAttribute('uv',new T.Uint8BufferAttribute(g.getAttribute('uv').array,2));g.setAttribute('cityBay',new T.Uint8BufferAttribute(new Uint8Array(g.getAttribute('position').count),1));
   g.rotateY(-Math.atan2(dz,dx));g.translate((a[0]+c[0])/2,y,(a[1]+c[1])/2);gs.push(g);}}
  return gs;}
 const oldHigh=legacy(centres.filter(y=>y>b.h*.48)),oldLow=legacy(centres.filter(y=>y<=b.h*.48)),newLow=legacy(candidate.lowerCentres);
 assert.equal(oldLow.length,newLow.length);
 for(let i=0;i<oldLow.length;i++)for(const attr of ['position','normal','uv','cityBay']){
  const a=oldLow[i].attributes[attr].array,z=newLow[i].attributes[attr].array;assert.ok(a.length===z.length&&a.every((v,j)=>v===z[j]),'lower ribbons exact');
 }
 const g=candidate.geometry;assert.equal(g.attributes.position.count/4,192);assert.equal(g.index.count/3,384);assert.equal(oldHigh.reduce((s,m)=>s+m.index.count/3,0),864);
 for(const attr of ['position','normal','uv','cityBay']){
  const a=g.attributes[attr],old=oldLow[0].attributes[attr];assert.ok(a.array.constructor===old.array.constructor&&a.itemSize===old.itemSize&&a.normalized===old.normalized,'merge layout exact');assert.ok(a.array.every(Number.isFinite));
 }
 const P=g.attributes.position,N=g.attributes.normal,boxes=[];
 for(let i=0;i<P.count;i+=4){
  const pts=Array.from({length:4},(_,j)=>[P.getX(i+j),P.getY(i+j),P.getZ(i+j)]);
  const match=edges.filter(e=>e.length>=6&&e.length<=120&&pts.every(q=>{const dx=q[0]-e.a[0],dz=q[2]-e.a[1],u=dx*e.ux+dz*e.uz,d=dx*e.nx+dz*e.nz;return u>=.3-1e-4&&u<=e.length-.3+1e-4&&d>=.0619&&d<=.0621}));
  assert.equal(match.length,1);const ed=match[0],Y=(pts[0][1]+pts[1][1])/2;
  assert.ok(Y>b.h*.48&&Math.abs(pts[0][1]-pts[1][1]-1.58)<.001);
  const us=pts.map(q=>(q[0]-ed.a[0])*ed.ux+(q[2]-ed.a[1])*ed.uz);boxes.push({ed,Y,min:Math.min(...us),max:Math.max(...us)});
  const cross=new T.Vector3(...pts[1]).sub(new T.Vector3(...pts[0])).cross(new T.Vector3(...pts[2]).sub(new T.Vector3(...pts[0]))).normalize();assert.ok(cross.dot(new T.Vector3(ed.nx,0,ed.nz))>.999);
  for(let j=0;j<4;j++)assert.ok(Math.abs(N.getX(i+j)-ed.nx)<1e-6&&Math.abs(N.getZ(i+j)-ed.nz)<1e-6);
 }
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],z=boxes[j];if(a.ed===z.ed&&Math.abs(a.Y-z.Y)<.01)assert.ok(Math.min(a.max,z.max)-Math.max(a.min,z.min)<=1e-6,'no pane overlap');}
 for(const q of [{...b,id:'other'},{...b,name:'other'},{...b,h:47},{...b,neighbourhood:true},{...b,part:true},{...b,p:b.p.slice(1)},{...b,special:'x'},{...b,minHeight:2},{...b,holes:[[]]}]){
  const c=original.clone();assert.ok(!isTorreDrinExterior(q));assert.ok(!tintTorreDrinWalls(q,c));assert.ok(c.attributes.color.array.every(x=>x===255));assert.equal(torreDrinUpperPanes(T,q,edges,centres),null);c.dispose();
 }
 oldHigh.concat(oldLow,newLow,g,original,shell).forEach(m=>m.dispose());
}
test('Torre Drin exterior keeps shell/roof/lower ribbons and reuses upper-glass batch',()=>{
 verifyDrinUpper({T,WORLD,REFERENCE_BUILDINGS,INSTITUTION_BUILDING_IDS,LANDMARK_REPLACED_IDS,AGED_HOUSING_IDS,ECONOMY_BUILDING_IDS,facadeEdges,upperWindowCentres,isTorreDrinExterior,tintTorreDrinWalls,torreDrinUpperPanes,host});
});
