import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {paintBatches} from './PriorityStencils';
import {StreetDetailLayer} from './StreetDetailLayer';
import type {Decal} from './roadDetailCore.mjs';

afterEach(()=>vi.restoreAllMocks());

const stop={kind:'stop-stencil',node:'s',x:8,z:3,w:2.38,d:3.84,yaw:1.2};
const wide={...stop,w:5.48,x:70,node:'v'};
const giveWay={...stop,kind:'yield-stencil',node:'g',x:150};
const crossing=(node:string,x:number)=>[-3,-2,-1,1,2,3].map(delta=>({
  kind:'node-zebra',x:x+delta,z:0,w:.44,d:2.7,node,yaw:0
}));
const layerFor=(decals:Decal[])=>new StreetDetailLayer({roads:[],buildings:[]},{
  cycles:[],posts:[],decals,accuracy:'fixture'
},[],{textureSize:1024});

it('cuts all bars at a grazing race ribbon, without removing a second run from the same way',()=>{
  const bars=[...crossing('one',50),...crossing('two',81)]
    .map(p=>({...p,kind:'way-zebra',evidence:'osm-way:1'}));
  const skip={...stop,kind:'center'};
  const groups=paintBatches([stop,wide,giveWay,...bars,skip],['center'],(x,z,r)=>x+r>53&&x<60);
  expect(groups.get('mapped-zebra')).toEqual(bars.slice(6));
  expect(groups.has('center')).toBe(false);
  expect(groups.get('stop-stencil')).toEqual([stop]);
  expect(groups.get('stop-wide')).toEqual([wide]);
  expect(groups.get('yield-stencil')).toEqual([giveWay]);
});

it('keeps the crossing intact on either side of the 100 metre battery radius and at the 400 instance cap',()=>{
  const layer=layerFor(crossing('one',99));
  const batch=layer.group.getObjectByName('Street paint:mapped-zebra') as T.InstancedMesh;
  layer.update(1,{x:0,z:0},true);expect(batch.count).toBe(6);
  layer.update(2,{x:-2,z:0},true);expect(batch.count).toBe(0);
  layer.dispose();
  const dense=layerFor(Array.from({length:70},(_,i)=>crossing(String(i),i)).flat());
  dense.update(1,{x:0,z:0},true);
  const limited=dense.group.getObjectByName('Street paint:mapped-zebra') as T.InstancedMesh;
  expect(limited.count).toBe(396);
  dense.dispose();
});

it('renders one local cutout per approach style, facing incoming traffic, then releases each once',()=>{
  const noop=()=>{};
  const ctx={fillRect:vi.fn(),scale:vi.fn(),translate:noop,beginPath:noop,moveTo:noop,
    lineTo:noop,closePath:noop,stroke:noop};
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const layer=layerFor([stop,wide,giveWay]);
  const styles=['stop-stencil','stop-wide','yield-stencil'];
  const meshes=styles.map(k=>layer.group.getObjectByName('Street paint:'+k) as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>);
  expect(ctx.fillRect).toHaveBeenCalledTimes(7);
  expect(ctx.scale.mock.calls[0][0]).toBeGreaterThan(ctx.scale.mock.calls[1][0]);
  layer.update(0,{x:0,z:0},true);
  expect(meshes.map(m=>m.count)).toEqual([1,1,0]);
  layer.update(1,{x:0,z:0});
  expect(meshes.map(m=>m.count)).toEqual([1,1,1]);
  const releases=meshes.map(mesh=>{
    const matrix=new T.Matrix4();
    mesh.getMatrixAt(0,matrix);
    const point=new T.Vector3(0,0,1).transformDirection(matrix);
    expect(point.x).toBeCloseTo(Math.sin(stop.yaw));
    expect(point.z).toBeCloseTo(Math.cos(stop.yaw));
    expect(mesh.material.alphaTest).toBeGreaterThan(0);
    const map=mesh.material.map!;
    expect(map).toBeInstanceOf(T.CanvasTexture);
    return vi.spyOn(map,'dispose');
  });
  layer.dispose();layer.dispose();
  for(const release of releases)expect(release).toHaveBeenCalledTimes(1);
});

it('skips a stencil rather than rendering a solid rectangle without a canvas',()=>{
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
  const layer=layerFor([stop]);
  expect(layer.group.getObjectByName('Street paint:stop-stencil')).toBeUndefined();
  layer.dispose();
});
