import * as T from 'three';
import {expect,it} from 'vitest';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import {ordinaryRoofTint,sourceBuildingColour} from './buildingAppearance';
import {MappedBuildingCells} from './MappedBuildingCells';
const examples=WORLD.buildings.filter(b=>b.neighbourhood&&ordinaryRoofTint(b));
const tinted=examples.find(b=>ordinaryRoofTint(b)![0]===204)!;
const white=examples.find(b=>ordinaryRoofTint(b)![0]===255)!;
it('keeps deterministic neutral roof pigments on ordinary flat shells only',()=>{
 expect(ordinaryRoofTint(tinted)).toEqual([204,212,217]);
 expect(ordinaryRoofTint(white)).toEqual([255,255,255]);
 expect(ordinaryRoofTint({...tinted,name:'named shell'})).toBeNull();
 expect(ordinaryRoofTint({...tinted,reviewedCentralRelation:true})).toBeNull();
 expect(ordinaryRoofTint({...tinted,reviewedWall:1})).toBeNull();
 expect(ordinaryRoofTint({...tinted,roofShape:'gabled'})).toBeNull();
 const civic=WORLD.buildings.find(b=>CIVIC_EXTERIORS.has(String(b.id)))!;
 expect(civic).toBeTruthy();expect(ordinaryRoofTint(civic)).toBeNull();
 for(const tags of [{'roof:colour':'#336699'},{'roof:material':'metal'},{operator:'known'},{access:'private'}]){
  const b={...tinted,tags:{...tinted.tags,...tags}};
  expect(ordinaryRoofTint(b)).toBeNull();
 }
 const explicit={...tinted,tags:{...tinted.tags,'roof:colour':'#336699'}};
 expect(sourceBuildingColour(explicit,false).getHexString()).toBe('336699');
});
it('merges near roof caps with normalized tint and retains neutral parapets and white control',()=>{
 const buildings=[tinted,white],wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells(buildings,wall,glass,true,false,true,true);
 const result=cells.build(buildings,true,true);
 try{
  const roofMaterial=(cells as unknown as {roof:T.MeshStandardMaterial}).roof;
  const roofs=result.children.find(o=>o instanceof T.Mesh&&o.material===roofMaterial) as T.Mesh;
  expect(roofs).toBeTruthy();
  const attr=roofs.geometry.getAttribute('color');
  expect(attr.array).toBeInstanceOf(Uint8Array);
  expect(attr.normalized).toBe(true);expect(attr.count).toBe(roofs.geometry.getAttribute('position').count);
  expect(roofMaterial.vertexColors).toBe(true);
  let tintedCount=0,whiteCount=0;
  for(let i=0;i<attr.count;i++){
   const a=attr.array.slice(i*3,i*3+3);
   if(a[0]===204&&a[1]===212&&a[2]===217)tintedCount++;
   else if(a[0]===255&&a[1]===255&&a[2]===255)whiteCount++;
   else throw Error('Unexpected roof tint');
  }
  expect(tintedCount).toBeGreaterThan(0);expect(whiteCount).toBeGreaterThan(0);
 } finally{
  result.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});cells.dispose();wall.dispose();glass.dispose();
 }
});


it('uses true 1.2 m scan scale only on eligible caps, never on parapets or named roofs',()=>{
 const ordinary={id:'anonymous-roof-fixture',p:[[0,0],[12,0],[12,8],[0,8]],h:9,tags:{building:'apartments','building:levels':'3'}};
 const named={...ordinary,name:'synthetic nonordinary control'};
 expect(ordinaryRoofTint(ordinary)).not.toBeNull();
 expect(ordinaryRoofTint(named)).toBeNull();
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([ordinary],wall,glass,false,false,false);
 const groups=[cells.build([ordinary],true,true),cells.build([named],true,true)];
 try{
  const material=(cells as unknown as {roof:T.MeshStandardMaterial}).roof;
  const meshes=groups.map(group=>group.children.find(o=>o instanceof T.Mesh&&o.material===material) as T.Mesh);
  const [a,b]=meshes.map(m=>m.geometry);
  expect(a.getAttribute('position').array).toEqual(b.getAttribute('position').array);
  expect(a.getAttribute('normal').array).toEqual(b.getAttribute('normal').array);
  expect(a.getAttribute('uv').array.byteLength).toBe(b.getAttribute('uv').array.byteLength);
  const pos=a.getAttribute('position'),au=a.getAttribute('uv'),bu=b.getAttribute('uv');
  let caps=0,trim=0;
  for(let i=0;i<pos.count;i++){
   if(Math.abs(pos.getY(i)-(ordinary.h+.018))<1e-6){
    expect(au.getX(i)).toBeCloseTo(pos.getX(i)/1.2,5);
    expect(au.getY(i)).toBeCloseTo(pos.getZ(i)/1.2,5);
    expect(bu.getX(i)).toBeCloseTo(pos.getX(i)/3,5);
    expect(bu.getY(i)).toBeCloseTo(pos.getZ(i)/3,5);
    caps++;
   }else{
    expect(au.getX(i)).toBe(bu.getX(i));expect(au.getY(i)).toBe(bu.getY(i));trim++;
   }
  }
  expect(caps).toBe(6);expect(trim).toBeGreaterThan(0);
 }finally{
  groups.forEach(group=>group.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();}));
  cells.dispose();wall.dispose();glass.dispose();
 }
});
