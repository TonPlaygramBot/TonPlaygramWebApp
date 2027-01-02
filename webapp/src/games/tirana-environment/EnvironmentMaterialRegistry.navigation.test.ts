// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {EnvironmentMaterialRegistry} from './EnvironmentMaterialRegistry';

function mesh(geometry:T.BufferGeometry){
  const material=new T.MeshStandardMaterial();
  material.userData.environmentSurface=true;
  return new T.Mesh(geometry,material);
}
function light(){
  const result=new T.PointLight();
  result.userData.environmentLight='street';
  return result;
}
function finish(registry:EnvironmentMaterialRegistry,time:number,budget=384){
  for(let i=1;i<=10;i++)registry.update(time+i/60,budget);
}

for(const budget of [192,384])it('keeps mounted material and light siblings when an already visited city cell is removed, budget '+budget,()=>{
  for(const lightTarget of [false,true]){
    const scene=new T.Scene(),district=new T.Group(),geometry=new T.BoxGeometry();
    scene.add(district);
    const children=Array.from({length:450},(_,i)=>lightTarget&&i===budget-2?light():mesh(geometry));
    district.add(...children);
    const callback=vi.fn(),registry=new EnvironmentMaterialRegistry(scene,callback);
    const target=children[budget-2],previous=children[budget-3] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const tracked=()=>target instanceof T.PointLight?registry.lights.has(target):registry.materials.has(target.material);
    try{
      registry.update(0,10000);
      expect(tracked()).toBe(true);
      // The production scan visits the scene, district and budget-2 siblings.
      registry.update(3,budget);
      previous.removeFromParent();
      finish(registry,3,budget);
      expect(tracked()).toBe(true);
      // Reconciliation on the next complete pass removes the retired cell.
      registry.update(6,10000);
      expect(registry.materials.has(previous.material)).toBe(false);
      expect(tracked()).toBe(true);
      if(target instanceof T.Mesh)
        expect(callback.mock.calls.filter(([m])=>m===target.material)).toHaveLength(1);
    }finally{
      registry.dispose();geometry.dispose();
      for(const child of children)if(child instanceof T.Mesh)child.material.dispose();
    }
  }
});

it('skips detached nested descendants, follows reparented children and discovers new siblings on the next scan',()=>{
  const scene=new T.Scene(),old=new T.Group(),next=new T.Group(),added=new T.Group(),geometry=new T.BoxGeometry();
  const lead=mesh(geometry),moved=mesh(geometry),discarded=mesh(geometry),fresh=mesh(geometry);
  const deadLight=light(),newLight=light();
  scene.add(old,next);old.add(lead,moved,discarded,deadLight);added.add(fresh,newLight);
  const callback=vi.fn(),registry=new EnvironmentMaterialRegistry(scene,callback);
  try{
    // The walk is suspended inside old after its first mesh.
    registry.update(0,3);
    expect(registry.materials.has(lead.material)).toBe(true);
    old.removeFromParent();next.add(moved);scene.add(added);
    finish(registry,0);
    expect(registry.materials.has(moved.material)).toBe(true);
    expect(registry.materials.has(discarded.material)).toBe(false);
    expect(registry.lights.has(deadLight)).toBe(false);
    expect(registry.materials.has(fresh.material)).toBe(false);
    registry.update(3,10000);
    expect(registry.materials).toEqual(new Set([moved.material,fresh.material]));
    expect(registry.lights).toEqual(new Set([newLight]));
    expect(callback.mock.calls.filter(([m])=>m===moved.material)).toHaveLength(1);
    expect(callback.mock.calls.filter(([m])=>m===discarded.material)).toHaveLength(0);
    // Cancel a partially traversed snapshot and start a clean pass later.
    registry.update(6,2);registry.dispose();scene.clear();scene.add(moved);
    registry.update(9,10000);
    expect(registry.materials).toEqual(new Set([moved.material]));
    expect(registry.lights.size).toBe(0);
  }finally{
    registry.dispose();geometry.dispose();
    for(const m of [lead,moved,discarded,fresh])m.material.dispose();
  }
});
