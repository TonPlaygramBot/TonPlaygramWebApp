import {expect,it} from 'vitest';
import {NEIGHBOURHOOD} from './data.mjs';
import {appendBuildingShell,type ShellBatch} from './buildingShell';
import {SOURCE_REVIEWED_PAINT} from './facadePhotomaterials';

const selected=NEIGHBOURHOOD.buildings.find(b=>b.id==='802962369')!;
const opposite=NEIGHBOURHOOD.buildings.find(b=>b.id==='726180756')!;
const assemble=(building:typeof selected,enabled:boolean,batchMode=true)=>{
 const positions:number[]=[],colors:number[]=[],facades:number[]=[],windows:number[]=[];
 const batch:ShellBatch|undefined=batchMode?{indices:[],normals:[],uv:[]}:undefined;
 appendBuildingShell(building,positions,colors,facades,windows,undefined,batch,0,enabled);
 return {positions,colors,facades,windows,batch};
};

it('keeps the exact Ali Demi geometry and projected windows while coloring only the two reviewed edges',()=>{
 for(const batched of [true,false]){
  const before=assemble(selected,false,batched),after=assemble(selected,true,batched);
  expect(after.positions).toEqual(before.positions);expect(after.windows).toEqual(before.windows);expect(after.batch).toEqual(before.batch);
  const changed=after.facades.flatMap((v,i)=>v!==before.facades[i]?[i]:[]);
  expect(changed).toHaveLength(batched?8:12);
  const corners=new Set(['1295.71,27.04','1290.61,19.7','1262.58,23.9']);
  for(let i=0;i<after.facades.length;i++){
   if(changed.includes(i)){
    expect(after.facades[i]%16).toBe(SOURCE_REVIEWED_PAINT);
    expect(corners.has([after.positions[i*3],after.positions[i*3+2]].join(','))).toBe(true);
    expect(after.colors.slice(i*3,i*3+3)).not.toEqual(before.colors.slice(i*3,i*3+3));
   }else expect(after.colors.slice(i*3,i*3+3)).toEqual(before.colors.slice(i*3,i*3+3));
  }
 }
});

it('does not supersede mapped facade tags, a revised outline, the opposite building, or a changed height',()=>{
 const changedOutline={...selected,p:(selected.p as [number,number][]).map(([x,z],i)=>[x+(i===0?.03:0),z])};
 for(const building of [opposite,changedOutline,{...selected,h:25.8},{...selected,tags:{...selected.tags,'building:material':'stone'}},{...selected,tags:{...selected.tags,'building:colour':'#cecece'}}])
  expect(assemble(building,true)).toEqual(assemble(building,false));
});
