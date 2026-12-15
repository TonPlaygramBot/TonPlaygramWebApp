// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {MappedBuildingCells} from '../tirana-neighbourhood/MappedBuildingCells';
import {appendBuildingShell,shellGeometry,type ShellBatch} from '../tirana-neighbourhood/buildingShell';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {housingGeometry} from './HousingDetails';
import {mappedHouseRoof} from './housingCore.mjs';
import {buildingGround} from './terrainCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';

const find=(id:string)=>NEIGHBOURHOOD.buildings.find(b=>b.id===id);
function shell(b:any,compact=true){
 const positions:number[]=[],colours:number[]=[],facades:number[]=[],windows:number[]=[];
 const batch:ShellBatch|undefined=compact?{indices:[],normals:[],uv:[]}:undefined;
 appendBuildingShell(b,positions,colours,facades,windows,undefined,batch);
 return shellGeometry(positions,colours,facades,windows,batch);
}

it('mounts only matching roof kits and preserves the recorded colour on every pitched face',()=>{
 const b=find('331542774');
 expect(mappedHouseRoof(b)).toBeTruthy();
 for(const change of [{h:b.h+1},{minHeight:1},{roofShape:'flat'},{holes:[b.p]},
    {p:b.p.map(([x,z]:number[])=>[x+.02,z])},{tags:{...b.tags,historic:'monument'}}]){
  expect(mappedHouseRoof({...b,...change})).toBeNull();
 }
 let count=0,coloured=0;
 for(const home of NEIGHBOURHOOD.buildings){
  const kit=mappedHouseRoof(home);
  if(!kit)continue;
  count++;
  const g=shell(home);
  try{
   const pos=g.getAttribute('position'),normal=g.getAttribute('normal');
   const offset=pos.count-kit.mesh.p.length/3;
   const tag=home.tags['roof:colour'];
   if(tag)coloured++;
   const colour=tag?new T.Color(tag):null;
   for(let i=offset;i<pos.count;i++){
    expect(normal.getY(i)).toBeGreaterThan(0);
    expect(pos.getY(i)-buildingGround(home)).toBeCloseTo(kit.mesh.p[3*(i-offset)+1],4);
    expect(g.getAttribute('cityWindow').getZ(i)).toBe(0);
    if(colour)expect(g.getAttribute('color').getX(i)).toBeCloseTo(colour.r,4);
   }
  }finally{g.dispose();}
 }
 expect(count).toBeGreaterThan(370);expect(coloured).toBe(11);
});

it('lifts the Selim Brahja hip to the reviewed eaves without changing the original kit',()=>{
 const raw=find('459234223'),original=mappedHouseRoof(raw)!;
 const b=reviewedBuildingHeight(raw),roof=mappedHouseRoof(b)!;
 expect(b.h).toBe(9.6);
 expect(roof.anchor.height).toBeCloseTo(12.3,4);
 expect(roof.mesh.p).toEqual(original.mesh.p.map((v,i)=>i%3===1?v+(b.h-raw.h):v));
 expect(roof.mesh.n).toEqual(original.mesh.n);
 expect(roof.mesh.c).toEqual(original.mesh.c);
 expect(mappedHouseRoof(raw)!.anchor.height).toBe(5.9);
 for(const change of [{h:12.8},{originalHeight:6.4},{visualHeightSource:null},
   {p:b.p.map(([x,z]:number[])=>[x+.02,z])},{roofShape:'flat'}]){
  expect(mappedHouseRoof({...b,...change})).toBeNull();
 }
});

it.each(['838247435','459234223'])('retains the pitched silhouette of %s through detail streaming, without a second flat terrace',id=>{
 const b=reviewedBuildingHeight(find(id)),kit=mappedHouseRoof(b)!;
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([b],wall,glass,false,false);
 const near=housingGeometry(b,true),preview=housingGeometry(b);
 const indexed=shell(b),direct=shell(b,false),expanded=indexed.toNonIndexed();
 try{
  expect(expanded.getAttribute('position').array).toEqual(direct.getAttribute('position').array);
  expect(cells.build([b],true).children).toHaveLength(0);
  expect(preview.getAttribute('position').count-near.getAttribute('position').count).toBe(kit.mesh.p.length/3);
  for(const item of [indexed,direct,preview]){
   item.computeBoundingBox();
   expect(item.boundingBox!.max.y-buildingGround(b)).toBeCloseTo(kit.anchor.height,4);
  }
  near.computeBoundingBox();
  expect(near.boundingBox!.max.y-buildingGround(b)).toBeLessThanOrEqual(b.h);
 }finally{
  for(const g of [indexed,direct,expanded,preview,near])g.dispose();
  cells.dispose();wall.dispose();glass.dispose();
 }
});

it('seats modern Studenti window frames within each recorded floor and joins guardrails to the sill',()=>{
 for(const b of [find('1217286572'),find('1217286573')]){
  const g=housingGeometry(b,true),base=buildingGround(b);
  try{
   g.computeBoundingBox();
   expect(g.boundingBox!.max.y-base).toBeCloseTo(b.h,4);
   const p=g.getAttribute('position');
   const e=facadeEdges(b.p).sort((a,b)=>b.length-a.length)[0];
   const rails=new Set<number>();
   for(let i=0;i<p.count;i++){
    const y=p.getY(i)-base;
    const d=(p.getX(i)-e.a[0])*e.nx+(p.getZ(i)-e.a[1])*e.nz;
    if(Math.abs(d-.585)<.001)rails.add(Math.floor(y/3.2));
   }
   expect(rails.size).toBe(b.levels);
  }finally{g.dispose();}
 }
});
