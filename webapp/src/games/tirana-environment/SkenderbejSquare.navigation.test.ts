// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {NativeLandmarkLayer} from '../tirana-landmarks/NativeLandmarkLayer';
import {resolveNativeLandmarks} from '../tirana-landmarks/nativeLocations.mjs';
import {WORLD} from '../tiranastreets-november/shared/centralWorld.mjs';
import {OperaFountain,operaPond} from './OperaFountain';
import {drawSquareSlabs} from './SquarePaving';

function disposal(root:T.Object3D){
  const resources=new Set<T.Material|T.BufferGeometry>();
  root.traverse(o=>{
    if(o instanceof T.Mesh||o instanceof T.Points||o instanceof T.LineSegments){
      resources.add(o.material);resources.add(o.geometry);
    }
  });
  let disposals=0;
  for(const resource of resources)resource.addEventListener('dispose',()=>disposals++);
  return ()=>expect(disposals).toBe(resources.size);
}

it('keeps the original survey anchor and shares each local finish between sculpture LODs',()=>{
  const site=resolveNativeLandmarks(WORLD).landmarks.find(l=>l.id==='skanderbeg')!;
  const layer=new NativeLandmarkLayer([site]);
  const [lod]=layer.lods;
  expect(lod.position.toArray()).toEqual([site.x,site.groundY,site.z]);
  expect(lod.rotation.y).toBe(site.yaw);
  const [near,far]=lod.levels.map(l=>l.object.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]);
  expect(near.length).toBe(3);
  expect(far.length).toBe(2);
  for(const group of [near,far]){
    const triangles=group.reduce((sum,m)=>sum+m.geometry.getAttribute('position').count/3,0);
    expect(triangles).toBeLessThan(group===near ? 33000 : 3300);
    for(const key of ['bronze','pale']){
      const mesh=group.find(m=>m.name.endsWith(':'+key))!;
      expect(mesh.material).toBe(near.find(m=>m.name.endsWith(':'+key))!.material);
      expect(mesh.material.vertexColors).toBe(true);
      const color=mesh.geometry.getAttribute('color');
      expect(color.count).toBe(mesh.geometry.getAttribute('position').count);
      expect(color.normalized).toBe(true);
      expect(new Set(color.array).size).toBeGreaterThan(12);
      expect(color.array.every(v=>v>0&&v<255)).toBe(true);
    }
  }
  const verify=disposal(layer.group);
  layer.dispose();layer.dispose();verify();
});

it('uses the original pond boundary, excludes racing ribbons and bounds animated spray',()=>{
  const ring=operaPond(WORLD)!;
  expect(ring[0]).toEqual([134.47,-202.45]);
  expect(operaPond(WORLD,(x,z,r)=>Math.hypot(x-139,z+195.41)<r)).toBeUndefined();
  expect(operaPond({origin:WORLD.origin,water:[]})).toBeUndefined();
  expect(operaPond({origin:[0,0],water:WORLD.water})).toBeUndefined();
  const initial=JSON.stringify(ring),fountain=new OperaFountain(ring);
  expect(fountain.group.position.x).toBe(132.18);
  expect(fountain.group.position.z).toBe(-195.41);
  expect(fountain.group.children).toHaveLength(4);
  expect(JSON.stringify(ring)).toBe(initial);
  for(const o of fountain.group.children){
    const p=(o as T.Mesh).geometry.getAttribute('position');
    expect(p.array.every(Number.isFinite)).toBe(true);
    for(let i=0;i<p.count;i++)if(Math.hypot(p.getX(i),p.getZ(i))>7.42)throw Error('Escaped mapped pond');
  }
  const jets=fountain.group.children.find(o=>o instanceof T.Points) as T.Points;
  const p=jets.geometry.getAttribute('position') as T.BufferAttribute;
  expect(p.count).toBeLessThan(600);
  const before=p.array.slice();
  fountain.update(.4);
  expect(before).not.toEqual(p.array);
  const v=p.version;
  fountain.update(.4);
  fountain.update(.47,undefined,true);
  fountain.update(.6,{x:0,z:0});
  expect(fountain.group.visible).toBe(false);
  expect(v).toBe(p.version);
  fountain.update(0);
  expect(p.array).toEqual(before);
  const verify=disposal(fountain.group);
  fountain.dispose();fountain.dispose();fountain.update(5);
  verify();expect(fountain.group.children).toHaveLength(0);
});

it('uses a deterministic seam-safe repeat of individually veined slabs',()=>{
  function trace(){
    const slabs:string[]=[],angles:number[]=[];
    let depth=0;
    const c={
      fillStyle:'',fillRect(_x:number,_y:number,w:number,h:number){if(w===63&&h===63)slabs.push(this.fillStyle);},
      save(){depth++},restore(){depth--},rotate(a:number){angles.push(a);},
      beginPath(){},rect(){},clip(){},translate(){},moveTo(){},bezierCurveTo(){},stroke(){}
    };
    drawSquareSlabs(c as unknown as CanvasRenderingContext2D);
    expect(depth).toBe(0);
    expect(slabs.length).toBe(256);
    expect(new Set(slabs).size).toBeGreaterThan(12);
    expect(new Set(angles).size).toBe(256);
    return {slabs,angles};
  }
  expect(trace()).toEqual(trace());
});
