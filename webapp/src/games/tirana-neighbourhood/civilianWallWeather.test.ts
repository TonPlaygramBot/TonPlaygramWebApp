import {describe,it,expect} from 'vitest';
import {appendBuildingShell} from './buildingShell';
import {plainCivilianWall} from './plainCivilianWall.mjs';
import {cityBuildingFacadeClass,sourceSurfaceClass} from './facadePhotomaterials';
import {resolveExterior} from './buildingAppearance';
import {NEIGHBOURHOOD} from './data.mjs';
function shell(b:any,weather:boolean){
 const p:number[]=[],c:number[]=[],f:number[]=[],w:number[]=[];
 const batch={indices:[],normals:[],uv:[]};
 appendBuildingShell(b,p,c,f,w,undefined,batch,0,weather);
 return {p,c,f,w,batch};
}
describe('render-only anonymous civilian wall weathering',()=>{
 it('leaves geometry, windows, UV, roofs and material flags intact',()=>{
 const b={id:'civilian-ordinary-fixture',p:[[0,0],[12,0],[12,8],[0,8]],h:9,tags:{building:'yes','building:levels':'3'}};
 const a=shell(b,false),d=shell(b,true);
 expect(d.p).toEqual(a.p);expect(d.c).toEqual(a.c);expect(d.w).toEqual(a.w);expect(d.batch).toEqual(a.batch);
 expect(d.f.map(x=>x&63)).toEqual(a.f);
 expect(d.f.filter(x=>x&64)).toHaveLength(a.f.filter(x=>x!==0).length);
 expect(d.f.some(x=>x&64)).toBe(true);
 for(const tags of [{...b.tags,name:'Test named'},{...b.tags,'building:material':'brick'},{...b.tags,amenity:'school'},{...b.tags,building:'commercial'}]){
 const protectedB={...b,tags};expect(shell(protectedB,true)).toEqual(shell(protectedB,false));
 }
 });
 it('audits current map and samples across district cells',()=>{
 const mapped=NEIGHBOURHOOD.buildings;
 const selected=mapped.map(resolveExterior).filter(b=>plainCivilianWall(b)&&!sourceSurfaceClass(b)&&[4,6].includes(cityBuildingFacadeClass(b)));
 const cells=new Set(selected.map(b=>Math.floor(b.p[0][0]/960)+':'+Math.floor(b.p[0][1]/960)));
 const samples=selected.filter((_,i)=>i%Math.max(1,Math.floor(selected.length/25))===0);
 for(const b of samples){
 const a=shell(b,false),d=shell(b,true);
 expect(d.p).toEqual(a.p);expect(d.batch).toEqual(a.batch);
 expect(d.w).toEqual(a.w);expect(d.f.map(x=>x&63)).toEqual(a.f);
 expect(d.f.some(x=>x&64)).toBe(true);
 }
 console.log(JSON.stringify({mapped:mapped.length,eligible:selected.length,covered960mCells:cells.size,samples:samples.length}));
 expect(selected.length).toBeGreaterThan(500);
 });
});
