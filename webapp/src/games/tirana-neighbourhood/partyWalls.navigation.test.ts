import assert from 'node:assert/strict';
import {test} from 'vitest';
import * as T from 'three';
import {NEIGHBOURHOOD} from './data.mjs';
import {MATCHED_WALLS} from './matchedWalls.mjs';
import {coveredTo,firstExposedRow,indexPartyWalls,type PartyWalls} from './partyWalls.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {MappedBuildingCells} from './MappedBuildingCells';
import {allRoof,resolveExterior,windowRows} from './buildingAppearance';
import {appendBuildingShell,shellGeometry} from './buildingShell';
import {regionalWindowBayDimensions,wallWindowProjection} from './wallWindows.mjs';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';
import {installFacadePhotomaterials,sourceSurfaceClass,SOURCE_TONE,SOURCE_GLASS,SOURCE_STONE,SOURCE_SHEET,SOURCE_METAL} from './facadePhotomaterials';
import {HERO_IDS} from './assets.mjs';
import {COMPLETED_BUILDING_IDS} from '../tirana-city-completion/buildingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../tirana-city-source/neighbourhoodProfiles.mjs';
import {DEDICATED_ACCESS_BUILDING_IDS} from '../tiranastreets/shared/rooftopSiteConfig.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';

const mapped=NEIGHBOURHOOD.buildings.filter(b=>!HERO_IDS.has(b.id)&&!COMPLETED_BUILDING_IDS.has(b.id)&&
 !NEIGHBOURHOOD_REFERENCE_PROFILES[b.id]&&!DEDICATED_ACCESS_BUILDING_IDS.has(b.id)).map((b,_,hosts)=>reviewedBuildingHeight(b,hosts));
const byId=new Map(mapped.map(b=>[b.id,b]));
const walls=indexPartyWalls(mapped);

function streamed(b:any,index:PartyWalls){
 const p:number[]=[],c:number[]=[],f:number[]=[],w:number[]=[];
 appendBuildingShell(b,p,c,f,w,index);
 return shellGeometry(p,c,f,w);
}

test('confirmed shared edges have two opposite owners and fail closed on changed points, missing hosts and parts',()=>{
 assert.equal(MATCHED_WALLS.length%4,0);
 for(let i=0;i<MATCHED_WALLS.length;i+=4){
  const x=byId.get(String(MATCHED_WALLS[i])),y=byId.get(String(MATCHED_WALLS[i+2]));
  assert.ok(x&&y);
  const a=x.p[MATCHED_WALLS[i+1]],b=y.p[MATCHED_WALLS[i+3]];
  assert.equal(walls.get(a),y,x.id);
  assert.equal(walls.get(b),x,y.id);
  const left=facadeEdges(x.p).find(e=>e.a===a)!,right=facadeEdges(y.p).find(e=>e.a===b)!;
  assert.ok(left.nx*right.nx+left.nz*right.nz<-.9999);
 }
 const x=byId.get('404972883'),y=byId.get('623094560');
 assert.equal(indexPartyWalls([x]).get(x.p[0]),undefined);
 for(const edit of [{part:true},{minHeight:1},{p:y.p.map(([a,b]:number[])=>[a+.01,b])}]){
  assert.equal(indexPartyWalls([x,{...y,...edit}]).get(x.p[0]),undefined);
 }
 assert.equal(coveredTo(x,buildingGround(x)-2),-Infinity);
});

test('Skënder Luarasi shared wall keeps only the two upper rows of the taller block, at the original elevations',()=>{
 const short=byId.get('533764314'),tall=byId.get('533764315');
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([short,tall],wall,glass,false,false);
 try{
  for(const [b,i,count] of [[short,18,0],[tall,0,2]] as const){
   const base=buildingGround(b),rows=windowRows(b);
   const edge=facadeEdges(b.p).find(e=>e.a===b.p[i])!;
   const covered=coveredTo(walls.get(edge.a),base);
   const first=firstExposedRow(rows,covered);
   assert.equal(rows.length-first,count);
   const far=streamed(b,walls),near=cells.build([b],true);
   try{
    const positions=far.getAttribute('position'),bay=far.getAttribute('cityWindow');
    const close=(near.children.find(o=>o instanceof T.Mesh&&o.material===glass) as T.Mesh).geometry.getAttribute('position');
    const levels=new Set<number>();
    let visible=0,hidden=0;
    for(const p of [positions,close]){
     for(let k=0;k<p.count;k++){
      const x=p.getX(k)-edge.a[0],z=p.getZ(k)-edge.a[1],u=x*edge.ux+z*edge.uz;
      if(u<-.001||u>edge.length+.001)continue;
      // Adjacent faces share both end vertices. Check the whole triangle.
      const start=k-k%3;
      const offset=p===close?.055:0;
      if(![start,start+1,start+2].every(j=>Math.abs((p.getX(j)-edge.a[0])*edge.nx+
          (p.getZ(j)-edge.a[1])*edge.nz-offset)<.002))continue;
      const y=p.getY(k)-base;
      if(p===close){
       assert.ok(y>covered);
       levels.add(Math.floor(y/3.2));
      }else if(bay.getZ(k)>0){
       assert.ok(y>=covered-.001);visible++;
      }else hidden++;
     }
    }
    assert.ok(hidden>=6);
    assert.equal(visible>0,count>0);
    assert.deepEqual([...levels].sort((a,b)=>a-b),count?[10,11]:[]);
   }finally{
    far.dispose();near.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
   }
  }
 }finally{cells.dispose();wall.dispose();glass.dispose();}
});

test('district and party-wall lookups are released with the world',()=>{
 const a=byId.get('533764314'),b=byId.get('533764315');
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([a,b],wall,glass,false,false);
 const internals=cells as unknown as {lookup:Map<string,unknown>;partyWalls:PartyWalls};
 try{
  assert.equal(internals.partyWalls.get(a.p[18]),b);
  assert.ok(internals.lookup.size);
  cells.dispose();
  assert.equal(internals.lookup.size,0);
  assert.equal(internals.partyWalls.get(a.p[18]),undefined);
 }finally{cells.dispose();wall.dispose();glass.dispose();}
});

test('recorded materials reach both shell passes, no ordinary windows or concrete caps on all-roof parts',()=>{
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([],wall,glass,true,false);
 try{
  for(const [id,side,top] of [['410277109',SOURCE_STONE,SOURCE_TONE],['1180789897',SOURCE_GLASS,0],
    ['1548894156',SOURCE_METAL,0],['1529330668',SOURCE_SHEET,SOURCE_TONE],['548010396',0,0]] as const){
   const b=byId.get(id);
   const far=streamed(b,walls),near=cells.build([b]);
   try{
    const close=near.children.find(o=>o instanceof T.Mesh&&o.material===wall) as T.Mesh;
    for(const g of [far,close.geometry]){
     const normal=g.getAttribute('normal'),finish=g.getAttribute('cityFacadeClass');
     for(let i=0;i<normal.count;i++)assert.equal(finish.getX(i),Math.abs(normal.getY(i))>.5?top:side,id);
    }
    if(id!=='410277109'){
     assert.equal(windowRows(resolveExterior(b)).length,0);
     assert.equal(near.children.some(o=>o instanceof T.Mesh&&o.material===glass),false);
     assert.equal(far.getAttribute('cityWindow').array.some(Boolean),false);
    }
    if(id==='1548894156'||id==='548010396')assert.equal(near.children.length,1);
   }finally{far.dispose();near.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});}
  }
 }finally{cells.dispose();wall.dispose();glass.dispose();}
});

test('tagged finishes bypass plaster colour and roughness without changing the shader attribute budget',()=>{
 const wall=new T.MeshStandardMaterial(),release=installFacadePhotomaterials(wall,undefined,false);
 try{
  const shader={...T.ShaderLib.standard,uniforms:{}};
  wall.onBeforeCompile(shader as Parameters<typeof wall.onBeforeCompile>[0],{} as T.WebGLRenderer);
  assert.match(shader.fragmentShader,/if \(taggedExterior\) diffuseColor.rgb = beforePlaster/);
  assert.match(shader.fragmentShader,/if \(taggedExterior\) normal = surfaceNormal/);
  assert.match(shader.fragmentShader,/if \(taggedExterior\) metalnessFactor/);
  assert.ok(shader.fragmentShader.indexOf('bool taggedExterior')<shader.fragmentShader.indexOf('#include <roughnessmap_fragment>'));
  const samplers=Array.from(shader.fragmentShader.matchAll(/uniform sampler2D (city\w+);/g),m=>m[1]);
  assert.equal(samplers.filter(k=>Object.hasOwn(shader.uniforms,k)).length,4);
 }finally{release.dispose();wall.dispose();}
});

test('audit shared-wall coverage, openings, copings and authored finishes without allocating district geometry',()=>{
 let sides=0,hiddenClose=0,hiddenFar=0,trim=0,partial=0,zero=0,roofOnly=0,roofs=0;
 const owners=new Set<string>(),districts=new Set<string>(),finishes:Record<string,number>={};
 for(const raw of mapped){
  const b=resolveExterior(raw),side=sourceSurfaceClass(b);
  if(side)finishes[side]=(finishes[side]||0)+1;
  if(sourceSurfaceClass(b,true))roofs++;
  if(b.tags?.['building:levels']==='0'){zero++;assert.equal(windowRows(b).length,0);}
  if(allRoof(b))roofOnly++;
  if(!b.p.some((p:number[])=>walls.has(p)))continue;
  const base=buildingGround(b),rows=windowRows(b),character=cityFacadeCharacter(b);
  for(const edge of facadeEdges(b.p)){
   const other=walls.get(edge.a);
   if(!other)continue;
   sides++;owners.add(b.id);districts.add(Math.floor(edge.x/960)+':'+Math.floor(edge.z/960));
   const cover=coveredTo(other,base),first=firstExposedRow(rows,cover);
   if(cover>=b.h-.02)trim++;
   const {columns}=regionalWindowBayDimensions(edge.length,character);
   hiddenClose+=columns*first;
   const projected=wallWindowProjection(b,rows,edge.length,character,true,true);
   if(projected){
    hiddenFar+=first*projected.columns;
    if(first&&first<rows.length)partial++;
   }
  }
 }
 console.info('Tirana shared walls',JSON.stringify({sides,owners:owners.size,districts:districts.size,hiddenClose,hiddenFar,trim,partial,zero,roofOnly,roofs,finishes}));
 assert.equal(sides,MATCHED_WALLS.length/2);
 assert.ok(owners.size>2000&&districts.size>10&&hiddenClose>1000&&partial>50);
});
