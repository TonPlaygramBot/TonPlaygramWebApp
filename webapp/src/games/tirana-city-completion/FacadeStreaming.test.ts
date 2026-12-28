import {expect,test,vi} from 'vitest';
import {InstancedMesh,MeshStandardMaterial,Group} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MappedBuildingCells} from '../tirana-neighbourhood/MappedBuildingCells';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {FacadeCompletionLayer} from './FacadeCompletionLayer';

test('Sauk windows wait for their own shell, then vanish on stream-out',()=>{
 const b=NEIGHBOURHOOD.buildings.find(b=>String(b.id)==='460557779')!;
 const viewer={x:1209,z:2640.1};
 const loader=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(()=>new Promise(()=>{}));
 const wall=new MeshStandardMaterial(),glass=new MeshStandardMaterial();
 const cells=new MappedBuildingCells([b],wall,glass,false,false,false);
 const facade=new FacadeCompletionLayer([b]);
 let t=0;
 const refresh=()=>{
  facade.update(t++,viewer,false,undefined,id=>cells.hasWall(id));
  const windows=facade.group.children.filter((m):m is InstancedMesh=>m instanceof InstancedMesh&&m.instanceMatrix.count===900);
  expect(windows.length).toBeGreaterThan(0);
  return windows.reduce((n,w)=>n+w.count,0);
 };
 try{
  expect(refresh()).toBe(0);
  expect(loader).not.toHaveBeenCalled();
  for(let i=0;i<24&&!cells.hasWall(String(b.id));i++)cells.update(viewer,false);
  expect(refresh()).toBeGreaterThan(0);
  cells.update({x:-4000,z:-3000},false);
  expect(refresh()).toBe(0);
  cells.dispose();
  expect(cells.hasWall(String(b.id))).toBe(false);
 }finally{loader.mockRestore();cells.dispose();facade.dispose();wall.dispose();glass.dispose();}
});

test('only committed batches are visible and cancellation releases published IDs',()=>{
 const blocks=Array.from({length:129},(_,i)=>{
  const x=10+i%12*22,z=10+Math.floor(i/12)*20;
  return {id:'unit-'+i,h:6.4,tags:{building:'house'},p:[[x,z],[x+12,z],[x+12,z+8],[x,z+8]]};
 });
 const wall=new MeshStandardMaterial(),glass=new MeshStandardMaterial();
 const cells=new MappedBuildingCells(blocks,wall,glass,false,false,false);
 const state=cells as unknown as {districts:{root?:Group}[];selectedDistricts:Set<unknown>;
   buildDistrict:(district:unknown)=>Generator<void,void>};
 const district=state.districts[0];
 state.selectedDistricts.add(district);
 const job=state.buildDistrict(district);
 const visible=()=>blocks.filter(b=>cells.hasWall(b.id)).length;
 try{
  expect(visible()).toBe(0);
  for(let i=0;i<128&&!district.root;i++)job.next();
  expect(visible()).toBe(128);
  district.root!.visible=false;expect(visible()).toBe(0);
  district.root!.visible=true;expect(visible()).toBe(128);
  job.return();
  expect(visible()).toBe(0);
 }finally{cells.dispose();wall.dispose();glass.dispose();}
});
