import {expect,it} from 'vitest';
import {ShaderLib} from 'three';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {appendBuildingShell,type ShellBatch} from './buildingShell';
import {durresRetailStreetWall} from './durresRetailFinish';
import {UrbanRoadCells} from './UrbanRoadCells';

const building=WORLD.buildings.find(b=>b.id==='478329154')!;
const shell=(b:typeof building,on:boolean)=>{
 const positions:number[]=[],colors:number[]=[],facades:number[]=[],windows:number[]=[];
 const batch:ShellBatch={indices:[],normals:[],uv:[]};
 appendBuildingShell(b,positions,colors,facades,windows,undefined,batch,0,on);
 return {positions,colors,facades,windows,batch};
};
it('preserves indexed shell and windows; changes only the documented wall',()=>{
 const before=shell(building,false),after=shell(building,true);
 for(const k of ['positions','windows','batch'] as const)expect(after[k]).toEqual(before[k]);
 const changed=after.facades.flatMap((v,i)=>v!==before.facades[i]?[i]:[]);
 expect(changed).toHaveLength(4);
 for(const i of changed)expect([-458.81,-406.28]).toContain(after.positions[i*3]);
 expect(after.colors).not.toEqual(before.colors);
});
it('respects surveyed facade tags, changed dimensions or edges',()=>{
 expect(durresRetailStreetWall(building,6)).toBe(true);
 expect(durresRetailStreetWall(building,5)).toBe(false);
 expect(durresRetailStreetWall({...building,h:12},6)).toBe(false);
 for(const kind of ['building:colour','facade:material']) {
  const next={...building,tags:{...building.tags,[kind]:'brown'}};
  expect(shell(next,true)).toEqual(shell(next,false));
 }
});
it('limits the new road treatment to opt-in albedo and existing raised pavement',()=>{
 const off=new UrbanRoadCells(false),on=new UrbanRoadCells(false,true);
 try{
  for(const name of ['asphalt','pavement'] as const){
   const shader=(layer:UrbanRoadCells)=>{
    const source={...ShaderLib.standard,uniforms:{}};
    layer[name].onBeforeCompile(source as never,{} as never);
    return source.fragmentShader;
   };
   expect(shader(off)).not.toContain('durresRetailSurfaceWeight');
   const selected=shader(on);
   expect(selected).toContain('if(abs(style-4.)>.5)return 0.;');
   expect(selected).toContain('durresRetailSurfaceWeight(vUrbanSurface,surfaceId)');
   expect(selected.includes('durresWeight*=step(.5,vPaving.z)')).toBe(name==='pavement');
   expect(on[name].customProgramCacheKey()).not.toEqual(off[name].customProgramCacheKey());
  }
 }finally{off.dispose();on.dispose();}
});
