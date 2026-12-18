// @vitest-environment node
import { expect,test } from 'vitest';
import * as T from 'three';
import { MappedBuildingCells } from './MappedBuildingCells';
import { beginCityFrame } from '../tiranastreets/renderSettings';

test('street buildings cast local shadows without drawing extra meshes or retaining casters in battery mode',()=>{
 const block=(x:number,z:number)=>({id:`${x}:${z}`,p:[[x,z],[x+16,z],[x+16,z+12],[x,z+12]],h:11,tags:{building:'apartments'}});
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const layer=new MappedBuildingCells([block(-24,-24),block(8,-24),block(-24,8),block(8,8),block(995,995)],wall,glass,false,false);
 const districts=()=>layer.group.children.filter(g=>g.name.startsWith('Mapped block')).flatMap(g=>g.children as T.Mesh[]);
 function settle(x:number,z:number,battery:boolean){
  for(let frame=0;frame<100;frame++){
   beginCityFrame(60);layer.update({x,z},battery);
   if(!layer.group.userData.pendingDistricts)break;
  }
 }
 try{
  settle(0,0,false);
  const original=districts();
  expect(original).toHaveLength(5);
  expect(original.filter(o=>o.castShadow)).toHaveLength(4);
  expect(original.every(o=>o.receiveShadow)).toBeTruthy();
  const nearest=original[0];
  expect(nearest.castShadow).toBeTruthy();
  settle(0,0,true);
  expect(districts()).toEqual(original);
  expect(original.some(o=>o.castShadow)).toBeFalsy();
  settle(1000,1000,false);
  expect(original.filter(o=>o.castShadow)).toHaveLength(1);
  expect(nearest.castShadow).toBeFalsy();
 }finally{layer.dispose();wall.dispose();glass.dispose();}
});
