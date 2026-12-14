import assert from 'node:assert/strict';
import {test} from 'vitest';
import * as T from 'three';
import {NEIGHBOURHOOD} from './data.mjs';
import {CENTRAL_RELATION_SHELLS} from '../tirana-city-source/centralRelationShells.mjs';
import {EXTERIOR_FIELDS,EXTERIOR_REVISIONS} from './exteriorRevisions.mjs';
import {resolveExterior,sourceBuildingColour,taggedRoofColour,windowRows} from './buildingAppearance';
import {appendBuildingShell,shellGeometry} from './buildingShell';
import {MappedBuildingCells} from './MappedBuildingCells';
import {HERO_IDS} from './assets.mjs';
import {COMPLETED_BUILDING_IDS} from '../tirana-city-completion/buildingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../tirana-city-source/neighbourhoodProfiles.mjs';
import {DEDICATED_ACCESS_BUILDING_IDS} from '../tiranastreets/shared/rooftopSiteConfig.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';

const mapped=NEIGHBOURHOOD.buildings.filter(b=>!HERO_IDS.has(b.id)&&!COMPLETED_BUILDING_IDS.has(b.id)&&
 !NEIGHBOURHOOD_REFERENCE_PROFILES[b.id]&&!DEDICATED_ACCESS_BUILDING_IDS.has(String(b.id)));
const byId=new Map(mapped.map(b=>[b.id,b]));

function checkBoth(b:any,check:(far:T.BufferGeometry,near:T.Group,glass:T.Material,wall:T.Material)=>void){
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([b],wall,glass,true,false,true);
 const p:number[]=[],c:number[]=[],f:number[]=[],w:number[]=[];
 appendBuildingShell(b,p,c,f,w);
 const far=shellGeometry(p,c,f,w),near=cells.build([b]);
 try{check(far,near,glass,wall);}
 finally{
  far.dispose();
  near.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
  cells.dispose();glass.dispose();wall.dispose();
 }
}

test('fresh exterior rows require the exact way and the same previous tags and outline',()=>{
 assert.equal(Object.keys(EXTERIOR_REVISIONS).length,14);
 for(const [id,r] of Object.entries(EXTERIOR_REVISIONS)){
  const b=byId.get(id);
  assert.ok(b,id);
  const raw=JSON.stringify(b),updated=resolveExterior(b);
  assert.equal(updated.h,b.h);assert.equal(updated.p,b.p);
  for(const key of EXTERIOR_FIELDS)assert.equal(updated.tags[key],r.current[key],id);
  assert.equal(JSON.stringify(b),raw);
  assert.equal(updated.siteUnderConstruction,r.current.building==='construction');
  for(const other of [
   {...b,tags:{...b.tags,'building:material':'stone'}},
   {...b,p:[...b.p.slice(0,-1),[b.p.at(-1)[0]+.1,b.p.at(-1)[1]]]},
   {...b,holes:[[[2,2],[3,3],[3,2]]]}
  ])assert.equal(resolveExterior(other),other);
 }
});

test('tagged roof and wall tones stay separate, with no concrete cap covering the close colour',()=>{
 const b=byId.get('1414079432'),resolved=resolveExterior(b);
 assert.equal(sourceBuildingColour(resolved).getHex(),0x3da958);
 assert.equal(sourceBuildingColour(resolved,false).getHex(),0x888888);
 assert.equal(sourceBuildingColour(byId.get('410277109'),false).getHex(),0xd3d3d3);
 assert.equal(taggedRoofColour({tags:{'roof:colour':'unknown'}}),null);
 checkBoth(b,(far,near,glass,wall)=>{
  const pos=far.getAttribute('position'),n=far.getAttribute('normal'),colour=far.getAttribute('color');
  let top=0,side=0;
  for(let i=0;i<pos.count;i++){
   const roof=n.getY(i)>.5;
   const observed=new T.Color().fromBufferAttribute(colour,i).multiplyScalar(1/(roof?.72:.95));
   assert.equal(observed.getHex(),roof?0x888888:0x3da958);
   if(roof)top++;else side++;
  }
  assert.ok(top&&side);
  const trim=near.children.find(m=>m instanceof T.Mesh&&m.material!==wall&&m.material!==glass) as T.Mesh;
  const v=trim.geometry.getAttribute('position');
  for(let i=0;i<v.count;i++)assert.ok(Math.abs(v.getY(i)-(buildingGround(b)+b.h+.018))>.001);
 });
});

test('genuine active sites, bridges, roofs and ruins cannot gain apartment glass in the near pass',()=>{
 for(const id of ['56015539','1181852091','1181852092','1200007723','419299127','464136287','1222372448','1482331507','1366700920','1529330668']){
  const b=byId.get(id);
  assert.ok(b,id);
  checkBoth(b,(far,near,glass)=>{
   assert.ok(far.getAttribute('cityWindow').array.every(v=>v===0),id);
   assert.equal(near.children.some(m=>m instanceof T.Mesh&&m.material===glass),false,id);
   assert.equal(!!near.getObjectByName('Tirana construction formwork'),!!resolveExterior(b).siteUnderConstruction);
  });
 }
});

test('reviewed commercial bases and retail courts have no invented row behind shops in either layer',()=>{
 for(const b of CENTRAL_RELATION_SHELLS){
  const rows=windowRows(b);
  assert.equal(rows.length,b.levels-1,b.id);
  assert.ok(rows.every(r=>r.y-r.height*.5>3.2));
  checkBoth(b,(far,near,glass)=>{
   const packed=far.getAttribute('cityWindow').array;
   assert.equal(packed.some(Boolean),b.levels>1,b.id);
   const panes=near.children.find(m=>m instanceof T.Mesh&&m.material===glass) as T.Mesh|undefined;
   assert.equal(!!panes,b.levels>1,b.id);
   if(panes){
    panes.geometry.computeBoundingBox();
    assert.ok(panes.geometry.boundingBox!.min.y>buildingGround(b)+3.2);
   }
  });
 }
});

test('oblique street and courtyard edges use actual metres in both wall passes',()=>{
 const b={id:'court',p:[[0,0],[8,6],[2,14],[-6,8]],holes:[[[1,5],[0,7],[2,8],[3,6]]],h:10,tags:{building:'yes'}};
 checkBoth(b,(far,near,glass,wall)=>{
  const nearShell=near.children.find(o=>o instanceof T.Mesh&&o.material===wall) as T.Mesh;
  for(const g of [far,nearShell.geometry]){
   const n=g.getAttribute('normal'),p=g.getAttribute('position'),uv=g.getAttribute('uv');
   let sides=0;
   for(let i=0;i<p.count;i+=3){
    if(Math.abs(n.getY(i))>.5){
     assert.ok(Math.abs(uv.getX(i)*4-p.getX(i))<.0001);
     assert.ok(Math.abs(uv.getY(i)*4-p.getZ(i))<.0001);
     continue;
    }
    for(const j of [i+1,i+2]){
     const length=Math.hypot(p.getX(i)-p.getX(j),p.getZ(i)-p.getZ(j));
     assert.ok(Math.abs(Math.abs(uv.getX(i)-uv.getX(j))*4-length)<.0001);
     assert.ok(Math.abs(uv.getY(j)*4-p.getY(j))<.0001);
    }
    sides++;
   }
   assert.equal(sides,16);
  }
 });
});

test('audit the old axis projection and unsupported window use over every ordinary neighbourhood shell',()=>{
 let edges=0,compressed=0,affected=0,roofs=0,ineligible=0;
 for(const b of mapped){
  let count=0;
  const current=resolveExterior(b);
  if(taggedRoofColour(current))roofs++;
  if(['roof','ruins','garage','greenhouse','bridge'].includes(current.tags?.building)){
   ineligible++;
   assert.equal(windowRows(current).length,0,b.id);
  }
  for(const ring of [b.p,...(b.holes||[])]){
   for(let i=0;i<ring.length;i++){
    const [x,z]=ring[i],[X,Z]=ring[(i+1)%ring.length];
    const span=Math.hypot(X-x,Z-z);
    if(span<.1)continue;
    edges++;
    if((Math.abs(Z-z)/span>.5?Math.abs(Z-z):Math.abs(X-x))/span<.90)count++;
   }
  }
  compressed+=count;
  if(count)affected++;
 }
 console.log('Shared façade audit',JSON.stringify({mapped:mapped.length,edges,compressed,affected,roofs,ineligible}));
 assert.ok(compressed>10000&&affected>5000);
 assert.equal(roofs,29);
});
