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

const halls=(root:T.Group)=>root.getObjectByName('Tirana:entrance-halls') as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;

it('keeps the carved portal and lobby glazing inside the original kit without covering the intercom',()=>{
  const root=new T.Group(),trim=new DoorTrim(root),batch=halls(root);
  try{
    const geometry=batch.geometry;
    const {min,max}=geometry.boundingBox!;
    expect(min.x).toBeGreaterThan(-1.375);
    expect(max.x).toBeLessThan(1.375);
    expect(min.y).toBeGreaterThanOrEqual(-1.231);
    expect(max.y).toBeLessThan(1.27);
    expect(max.z).toBeLessThan(.845);
    expect(geometry.index!.count/3).toBeLessThan(400);
    expect(batch.material.transparent).toBe(false);
    expect(batch.material.userData.environmentLight).toBe('apartment');
    const pane=geometry.getAttribute('finish'),xyz=geometry.getAttribute('position');
    let glassCount=0;
    for(let i=0;i<xyz.count;i++){
      if(pane.getX(i)!==1)continue;
      glassCount++;
      // Both leaves clear the centre bar and the address plaque's front face.
      expect(Math.abs(xyz.getX(i))).toBeGreaterThan(.0325);
      expect(Math.abs(xyz.getX(i))).toBeLessThan(.94);
      expect(xyz.getZ(i)).toBeGreaterThan(.1525);
      expect(xyz.getZ(i)).toBeLessThan(.16);
    }
    expect(glassCount).toBe(8);
    // Cast at the installed bell's centre. Only the recessed back may lie
    // behind that position, even when the two meshes are viewed head-on.
    const probe=new T.Mesh(geometry,batch.material);
    const ray=new T.Raycaster(new T.Vector3(1.199,.074,1),new T.Vector3(0,0,-1));
    const hit=ray.intersectObject(probe,false)[0];
    expect(hit.point.z).toBeLessThan(.081);
  }finally{trim.dispose();}
});

it('reuses door selection, style and pose in one draw, and retires every hall resource once',()=>{
  const root=new T.Group(),trim=new DoorTrim(root),batch=halls(root);
  const codes=batch.geometry.getAttribute('entryCode');
  const frame=(battery:boolean,n:number)=>{
    trim.reset();
    trim.include(undefined,new T.Matrix4(),{x:0,z:0},battery);
    for(let i=0;i<n;i++){
      const transform=new T.Matrix4().makeRotationY(.01*i).setPosition(i,1.25,1);
      trim.include(i*16+i%2,transform,{x:0,z:0},battery);
    }
    trim.flush();
    const expected=Math.min(n,battery?6:18);
    expect(batch.visible).toBe(expected>0);
    expect(batch.count).toBe(expected);
    const ref=new T.Matrix4(),pose=new T.Matrix4();
    for(let i=0;i<expected;i++){
      expect(codes.getX(i)).toBe(i%16);
      active(root)[i%2].getMatrixAt(Math.floor(i/2),ref);
      batch.getMatrixAt(i,pose);
      expect(pose.equals(ref)).toBe(true);
    }
  };
  frame(false,40);frame(true,40);frame(false,0);frame(false,2);
  const events=[batch,batch.material,batch.geometry].map(v=>vi.spyOn(v,'dispose'));
  trim.dispose();trim.dispose();
  for(const event of events)expect(event).toHaveBeenCalledTimes(1);
});

it('projects the same lobby through both panes and keeps the dusk light mask outside the stonework',()=>{
  const root=new T.Group(),trim=new DoorTrim(root);
  try{
    const shader={...T.ShaderLib.standard};
    halls(root).material.onBeforeCompile(shader as Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0],{} as T.WebGLRenderer);
    expect(shader.vertexShader).toContain('mat3(modelViewMatrix)*mat3(instanceMatrix)');
    expect(shader.fragmentShader).toContain('vec2 uv=pane+dir*depth');
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance*=hallLight');
    expect(shader.fragmentShader).toContain('smoothstep(18.,42.');
  }finally{trim.dispose();}
});

it('avoids superimposing different door leaves at a duplicate footprint but keeps opposite faces',()=>{
  const root=new T.Group(),trim=new DoorTrim(root);
  const pose=new T.Matrix4();
  try{
    for(const id of ['1110752433','1183048126']){
      const b=address(id),door=entrance(b);
      pose.makeRotationY(door.yaw).setPosition(door.x,door.y,door.z);
      const seed=doorSeed(b,door);
      expect(seed).toBeDefined();
      trim.include(seed,pose,door,false);
    }
    trim.flush();
    expect(halls(root).count).toBe(1);
    expect(active(root).map(m=>m.count)).toEqual([1,0]);
    const viewer=new T.Vector3().setFromMatrixPosition(pose);
    trim.include(1,pose.multiply(new T.Matrix4().makeRotationY(Math.PI)),viewer,false);
    trim.flush();
    expect(halls(root).count).toBe(2);
  }finally{trim.dispose();}
});
