import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {JunctionNames} from './JunctionNames';
import type {JunctionNameRow} from './junctionNameData.mjs';

afterEach(()=>vi.restoreAllMocks());

function setup(){
  const print=vi.fn();
  const noop=()=>{};
  const ctx={
    createLinearGradient:()=>({addColorStop:noop}),save:noop,restore:noop,translate:noop,
    fillRect:noop,strokeRect:noop,fillText:print,arc:noop,fill:noop,beginPath:noop,moveTo:noop,lineTo:noop,closePath:noop
  };
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const sites=Array.from({length:12},(_,i)=>{
    const row:JunctionNameRow=['source'+i,i*10,8,'Rruga e Çelësave '+i,'Bulevardi Bajram Curri '+i,0,Math.PI*.5];
    return {x:row[1],z:row[2],row};
  });
  const near=vi.fn((viewer:{x:number;z:number},radius:number,limit:number)=>
    sites.filter(p=>Math.hypot(viewer.x-p.x,viewer.z-p.z)<radius)
      .sort((a,b)=>Math.abs(a.x-viewer.x)-Math.abs(b.x-viewer.x)).slice(0,limit));
  const layer=new JunctionNames(near);
  const [tube,blades]=layer.group.children as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  return {layer,near,tube,blades,atlas:blades.material.map!,print};
}

it('reuses two instanced draws and stable inscriptions, preserving accent marks in both directions',()=>{
  const {layer,tube,blades,atlas,print}=setup();
  layer.update({x:0,z:8},false);
  expect(layer.group.children).toHaveLength(2);
  expect(tube.count).toBe(8);
  expect(blades.count).toBe(16);
  expect(print.mock.calls.some(c=>c[0]==='e Çelësave 0')).toBe(true);
  const matrix=new T.Matrix4();
  blades.getMatrixAt(1,matrix);
  expect(matrix.elements[0]).toBeCloseTo(0);
  expect(matrix.elements[2]).toBeCloseTo(-1);
  const geo=blades.geometry,normal=geo.getAttribute('normal'),p=geo.getAttribute('position'),uv=geo.getAttribute('uv');
  const sides=new Set<number>();
  for(let i=0;i<p.count;i++)if(Math.abs(normal.getZ(i))>.99){
    sides.add(Math.sign(normal.getZ(i)));
    expect((uv.getX(i)-.5)*normal.getZ(i)*p.getX(i)).toBeGreaterThanOrEqual(0);
  }
  expect(sides.size).toBe(2);
  const version=atlas.version;
  layer.update({x:31,z:8},false);
  expect(atlas.version).toBe(version);
  layer.update({x:100,z:8},false);
  expect(atlas.version).toBeGreaterThan(version);
  const tiles=geo.getAttribute('tile');
  expect(new Set(Array.from({length:16},(_,i)=>[tiles.getX(i),tiles.getY(i)].join())).size).toBe(16);
  layer.dispose();
});

it('limits battery draw distance and retires each GPU resource once after travel',()=>{
  const {layer,near,tube,blades,atlas}=setup();
  const viewer={x:15,z:8};
  layer.update(viewer,true);
  expect(near).toHaveBeenCalledWith(viewer,54,4);
  expect(blades.count).toBe(8);
  layer.update({x:600,z:0},false);
  expect(layer.group.visible).toBe(false);
  expect(tube.count).toBe(0);
  const spies=[tube,blades,tube.geometry,blades.geometry,tube.material,blades.material,atlas].map(m=>vi.spyOn(m,'dispose'));
  layer.dispose();layer.dispose();
  layer.update(viewer,true);
  expect(near).toHaveBeenCalledTimes(2);
  for(const dispose of spies)expect(dispose).toHaveBeenCalledTimes(1);
});
