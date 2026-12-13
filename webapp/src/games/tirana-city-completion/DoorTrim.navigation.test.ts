// @vitest-environment node
import * as T from 'three';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {expect,it,vi} from 'vitest';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {doorSeed,DoorTrim} from './doorTrim';
import {FacadeCompletionLayer} from './FacadeCompletionLayer';
import {facadeModules} from './facadeCore.mjs';
import {hash} from './placementCore.mjs';

const entrance=(b:any)=>facadeModules(b,{allowEstimatedHeight:true}).find(p=>p.model==='entrance_bay')!;
const address=(id:string)=>NEIGHBOURHOOD.buildings.find(b=>b.id===id)!;
const active=(root:T.Group)=>root.children.filter((o):o is T.InstancedMesh=>o instanceof T.InstancedMesh&&o.name.endsWith('-door'));

it('keeps door colours stable across the city and protects shops, landmarks, yards and custom sites',()=>{
  const kinds=new Set<number>();
  for(const id of ['795458426','682795187','623063602','669682207','1280989534','1170406859']){
    const b=address(id),door=entrance(b);
    const seed=doorSeed(b,door);
    expect(seed,id).toBe(hash(id));
    kinds.add(seed!&1);
  }
  expect(kinds.size).toBe(2);
  const home=address('795458426'),door=entrance(home);
  for(const altered of [{name:'Museum'},{part:true},{special:true},{minHeight:1},{h:2.6},
    {tags:{building:'house',historic:'yes'}},{tags:{building:'residential',shop:'yes'}},
    {tags:{building:'yes','building:material':'glass'}},{tags:{building:'construction'}},
    {id:'443994901'},{id:'682723386'}]){
    expect(doorSeed({...home,...altered},door)).toBeUndefined();
  }
  expect(doorSeed(home,{...door,model:'window_bay'})).toBeUndefined();
});

it('keeps the relief between the existing glass and pulls, limits batches and releases every new resource',()=>{
  const root=new T.Group(),trim=new DoorTrim(root),batches=active(root);
  const refresh=(battery:boolean,z=0)=>{
    trim.reset();
    for(let i=0;i<32;i++)trim.include(i,new T.Matrix4().makeTranslation(i,1.25,0),{x:0,z},battery);
    trim.flush();
    return batches.reduce((n,m)=>n+m.count,0);
  };
  expect(batches).toHaveLength(2);
  expect(refresh(false)).toBe(18);
  expect(refresh(true)).toBe(6);
  for(const m of batches){
    const {min,max}=m.geometry.boundingBox!;
    expect(Math.max(-min.x,max.x)).toBeLessThan(1.375);
    expect(min.y).toBeGreaterThan(-1.11);
    expect(max.y).toBeLessThan(1.27);
    expect(max.z).toBeLessThan(.262);
    const pos=m.geometry.getAttribute('position');
    for(let i=0;i<pos.count;i++)if(Math.abs(pos.getX(i))<=1.08)
      expect(pos.getZ(i)).toBeGreaterThan(.1525);
    expect(m.geometry.index!.count/3).toBeLessThan(600);
    expect(m.instanceColor?.count).toBe(18);
  }
  expect(refresh(true,35)).toBe(0);
  expect(batches.every(m=>!m.visible)).toBe(true);
  let freed=0;
  for(const m of batches){m.geometry.addEventListener('dispose',()=>freed++);m.addEventListener('dispose',()=>freed++);}
  (batches[0].material as T.Material).addEventListener('dispose',()=>freed++);
  trim.dispose();trim.dispose();
  expect(freed).toBe(5);
  expect(root.children).toHaveLength(0);
});

it('uses the identical hinge reference on baked and loaded Blender entrances and across cell changes',async()=>{
  const bytes=await readFile(new URL('../../../public/assets/tirana-streets/completion/city-completion-kit.glb',import.meta.url));
  const load=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(function(this:GLTFLoader){
    return this.parseAsync(new Uint8Array(bytes).buffer,'');
  });
  const b=address('795458426'),door=entrance(b);
  const layer=new FacadeCompletionLayer([b]);
  const matrices=()=>{
    const batch=active(layer.group).find(m=>m.visible)!;
    const m=new T.Matrix4();batch.getMatrixAt(0,m);
    return m.elements;
  };
  try{
    layer.update(0,door);
    const ref=matrices();
    expect(ref[12]).toBeCloseTo(door.x,3);
    expect(ref[14]).toBeCloseTo(door.z,3);
    expect(ref[8]).toBeCloseTo(Math.sin(door.yaw),5);
    await vi.waitFor(()=>expect(layer.group.userData.source).toBe('Blender glTF kit'));
    layer.update(1,door);
    expect(matrices()).toEqual(ref);
    layer.update(2,{x:1e5,z:1e5});
    expect(active(layer.group).every(m=>!m.count)).toBe(true);
    layer.update(3,door,true);
    expect(matrices()).toEqual(ref);
  }finally{layer.dispose();load.mockRestore();}
});
