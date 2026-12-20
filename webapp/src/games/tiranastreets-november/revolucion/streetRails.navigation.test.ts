// @vitest-environment node
import * as T from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createStreetRails } from './streetRails';

const fillText=vi.fn();
beforeEach(()=>{
  fillText.mockClear();
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>({fillText,fillRect(){}})})});
});
afterEach(()=>vi.unstubAllGlobals());

const straight={x:0,z:0,yaw:0,length:2.3};
type Batch=T.InstancedMesh<T.BufferGeometry,T.MeshPhongMaterial|T.MeshLambertMaterial>;

it('fits the supplied centres and headings exactly, with joined sections and four foot contacts each',()=>{
  const spans=[{x:7.1,z:-2,yaw:.62,length:9.5},{x:-4,z:3,yaw:-Math.PI/2,length:1.8}];
  const rails=createStreetRails(spans);
  const [metal,prints]=rails.group.children as Batch[];
  expect(metal.count).toBe(5);
  expect(prints.count).toBe(5);
  let index=0;
  for (const [i,{x,z,yaw,length}] of spans.entries()) {
    const local=new T.Matrix4().makeRotationY(yaw).setPosition(x,0,z).invert();
    const n=i ? 1 : 4;
    let end=-length/2;
    for (let j=0;j<n;j++) {
      const pose=new T.Matrix4(),sign=new T.Matrix4();
      metal.getMatrixAt(index,pose);
      prints.getMatrixAt(index++,sign);
      expect(sign.equals(pose)).toBe(true);
      pose.premultiply(local);
      const positions=metal.geometry.getAttribute('position');
      const point=new T.Vector3(), bounds=new T.Box3(), feet=new Set<string>();
      for (let k=0;k<positions.count;k++) {
        point.fromBufferAttribute(positions,k).applyMatrix4(pose);
        bounds.expandByPoint(point);
        if (point.y<1e-5 && Math.abs(point.z)>.31)
          feet.add(Math.sign(point.x-end-length/n/2)+','+Math.sign(point.z));
      }
      expect(feet.size).toBe(4);
      expect(bounds.min.y).toBeCloseTo(0,5);
      expect(bounds.max.y).toBeCloseTo(1.10);
      expect(bounds.min.z).toBeCloseTo(-.32,5);
      expect(bounds.max.z).toBeCloseTo(.32,5);
      expect(bounds.min.x).toBeCloseTo(end,5);
      end=bounds.max.x;
    }
    expect(end).toBeCloseTo(length/2,5);
  }
  rails.dispose();
});

it('keeps the vertical bars open and prints POLICIA the right way round from both pavements',()=>{
  const rails=createStreetRails([straight]);
  expect(fillText.mock.calls[0][0]).toBe('POLICIA');
  const [frame,sign]=rails.group.children as Batch[];
  for (const side of [1,-1]) {
    const cast=(x:number,y:number)=>new T.Raycaster(new T.Vector3(side*x,y,side),new T.Vector3(0,0,-side));
    expect(cast(0,.5).intersectObject(frame).length).toBeGreaterThan(0);
    expect(cast(.06,.5).intersectObject(frame)).toHaveLength(0);
    const left=cast(-.13,.79).intersectObjects([frame,sign])[0];
    const right=cast(.13,.79).intersectObjects([frame,sign])[0];
    expect(left.object).toBe(sign);
    expect(right.object).toBe(sign);
    expect(left.uv?.x).toBeCloseTo(.25);
    expect(right.uv?.x).toBeCloseTo(.75);
  }
  rails.dispose();
});

it('uses two shared draws over long runs and releases the texture and both batches exactly once',()=>{
  const scene=new T.Group();
  const rails=createStreetRails(Array.from({length:12},(_,z)=>({...straight,z,length:23})));
  scene.add(rails.group);
  const batches=rails.group.children as Batch[];
  expect(batches).toHaveLength(2);
  expect(fillText).toHaveBeenCalledTimes(1);
  const resources=batches.flatMap(mesh=>[mesh,mesh.geometry,mesh.material]);
  const release=resources.map(item=>vi.spyOn(item,'dispose'));
  const map=vi.spyOn(batches[1].material.map!,'dispose');
  for (const mesh of batches) {
    expect(mesh).toBeInstanceOf(T.InstancedMesh);
    expect(mesh.count).toBe(120);
    expect(mesh.geometry.index!.count/3).toBeLessThan(1000);
  }
  rails.dispose();
  rails.dispose();
  expect(scene.children).toHaveLength(0);
  expect(rails.group.children).toHaveLength(0);
  for (const dispose of [...release,map]) expect(dispose).toHaveBeenCalledTimes(1);
});

it('leaves an empty route free of meshes and textures',()=>{
  const rails=createStreetRails([]);
  expect(rails.group.children).toHaveLength(0);
  expect(fillText).not.toHaveBeenCalled();
  rails.dispose();
});
