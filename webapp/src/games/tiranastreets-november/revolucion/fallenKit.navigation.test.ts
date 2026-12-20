// @vitest-environment node
import * as T from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { kitDropLimit, kitReadyAge, kitPickupRadius, spraySocket } from './equipmentDrops.mjs';
import { createFallenKit } from './fallenKit';

beforeEach(()=>{
  // Only the texture painters need a DOM. Keep the real vertices and instance transforms.
  const ctx=new Proxy({}, {get:()=>()=>({addColorStop(){}})});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
});
afterEach(()=>{ vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const drop={id:1,x:4,z:-6,yaw:.74,age:0,spray:true};
const parts=['FNSH shield','FNSH shield rim','Police · rubber baton','Pepper spray'];
function fixture(){
  const scene=new T.Group();
  const kit=createFallenKit(scene);
  const mesh=(name:string)=>scene.getObjectByName(name) as T.InstancedMesh<T.BufferGeometry,T.Material>;
  function pose(name:string,i=0){
    const result=new T.Matrix4();
    mesh(name).getMatrixAt(i,result);
    return result;
  }
  function lowestPoint(name:string){
    const e=pose(name).elements,p=mesh(name).geometry.getAttribute('position');
    let y=Infinity;
    for (let i=0;i<p.count;i++) y=Math.min(y,e[1]*p.getX(i)+e[5]*p.getY(i)+e[9]*p.getZ(i)+e[13]);
    return y;
  }
  return {scene,kit,mesh,pose,lowestPoint};
}

it('keeps falling parts above the street, bounces and settles into a reproducible pose',()=>{
  const {kit,mesh,pose,lowestPoint}=fixture();
  const at=(age:number)=>kit.update([{...drop,age}],false);
  at(0);
  for(const part of parts) expect(pose(part).elements[13]).toBeGreaterThan(.9);
  const socket=new T.Vector3().copy(spraySocket).applyAxisAngle(new T.Vector3(0,1,0),drop.yaw)
    .add(new T.Vector3(drop.x,0,drop.z));
  expect(new T.Vector3().setFromMatrixPosition(pose(parts[3])).distanceTo(socket)).toBeLessThan(1e-5);
  for(let i=0;i<=80;i++){
    at(i/100);
    expect(pose(parts[0])).toEqual(pose(parts[1]));
    for(const part of parts) expect(lowestPoint(part),part+' at '+i+'cs').toBeGreaterThan(.015);
  }
  for(const part of parts.slice(1)) expect(lowestPoint(part),part).toBeLessThan(.026);
  // In the officer's frame the leading boot extends roughly half a
  // metre forward. No vertex of the settled rim can lie under it.
  const local=new T.Matrix4().makeRotationY(drop.yaw).setPosition(drop.x,0,drop.z).invert()
    .multiply(pose(parts[1]));
  const rim=mesh(parts[1]).geometry.getAttribute('position');
  let closest=-Infinity, farthest=0;
  const point=new T.Vector3();
  for (let i=0;i<rim.count;i++) {
    point.fromBufferAttribute(rim,i).applyMatrix4(local);
    closest=Math.max(closest,point.z);
    farthest=Math.max(farthest,Math.hypot(point.x,point.z));
  }
  expect(closest).toBeLessThan(-.51);
  expect(farthest).toBeLessThan(kitPickupRadius);
  const settled=parts.map(p=>pose(p));
  at(.523);
  const contact=pose(parts[2]);
  at(.61);
  expect(pose(parts[2]).elements[13]).toBeGreaterThan(contact.elements[13]+.02);
  at(15);
  expect(parts.map(p=>pose(p))).toEqual(settled);
  kit.update([{...drop,id:2,x:0},{...drop,age:.523}],false);
  expect(pose(parts[2],1)).toEqual(contact);
  kit.dispose();
});

it('respects pickup timing even with reduced motion and removes only collected kits',()=>{
  const {kit,mesh,pose}=fixture();
  const ring='Kit pickup ring',beacon='Kit pickup beacon';
  const ready={...drop,age:kitReadyAge};
  kit.update([drop],true);
  const still=parts.map(p=>pose(p));
  expect(mesh(ring).visible).toBe(false);
  kit.update([ready],true);
  const gleam=pose(beacon);
  kit.update([{...ready,age:10}],true);
  expect(pose(beacon)).toEqual(gleam);
  expect(parts.map(p=>pose(p))).toEqual(still);
  const other={...drop,id:2,x:-9,spray:false,age:kitReadyAge-.001};
  kit.update([other,ready],false);
  expect(mesh(ring).count).toBe(1);
  expect(mesh(beacon).count).toBe(1);
  expect(pose(ring).elements[12]).toBe(drop.x);
  expect(pose(ring).elements[14]).toBe(drop.z);
  expect(pose(parts[0],1)).toEqual(still[0]);
  expect(mesh(parts[2]).count).toBe(2);
  expect(mesh(parts[3]).count).toBe(1);
  kit.update([other],false);
  expect(mesh(parts[2]).count).toBe(1);
  expect(mesh(parts[3]).visible).toBe(false);
  expect(mesh(beacon).count).toBe(0);
  kit.dispose();
});

it('lazily pools a full district of drops, frees resources once and preserves the scene',()=>{
  const {kit,mesh,scene}=fixture();
  const root=scene.children[0],foreign=new T.Group();
  scene.add(foreign);
  kit.update([],false);
  expect(root.children).toHaveLength(0);
  const full=Array.from({length:kitDropLimit},(_,id)=>({...drop,id,age:2}));
  kit.update(full,false);
  const batches=[...root.children] as T.InstancedMesh<T.BufferGeometry,T.Material>[];
  for(const m of batches) expect(m.count).toBe(m.instanceMatrix.count);
  const checks=batches.flatMap(m=>[vi.spyOn(m,'dispose'),vi.spyOn(m.geometry,'dispose'),vi.spyOn(m.material,'dispose')]);
  const shieldMap=(mesh(parts[0]).material as T.MeshPhongMaterial).map!;
  const release=vi.spyOn(shieldMap,'dispose');
  kit.update([],false);
  expect(root.visible).toBe(false);
  for(const m of batches) expect(m.count).toBe(0);
  kit.update([drop],false);
  batches.forEach((m,i)=>expect(root.children[i]).toBe(m));
  kit.dispose();
  kit.dispose();
  kit.update(full,false);
  expect(scene.children).toEqual([foreign]);
  for(const check of [...checks,release]) expect(check).toHaveBeenCalledOnce();
});
