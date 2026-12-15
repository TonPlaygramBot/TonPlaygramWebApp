import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {paintBatches} from './PriorityStencils';
import {StreetDetailLayer} from './StreetDetailLayer';
import {buildRoadDetails,type Decal} from './roadDetailCore.mjs';

afterEach(()=>vi.restoreAllMocks());

const stop={kind:'stop-stencil',node:'s',x:8,z:3,w:2.38,d:3.84,yaw:1.2};
const wide={...stop,w:5.48,x:70,node:'v'};
const giveWay={...stop,kind:'yield-stencil',node:'g',x:150};
const crossing=(node:string,x:number)=>[-3,-2,-1,1,2,3].map(delta=>({
  kind:'node-zebra',x:x+delta,z:0,w:.44,d:2.7,node,yaw:0
}));
const layerFor=(decals:readonly Decal[])=>new StreetDetailLayer({roads:[],buildings:[]},{
  cycles:[],posts:[],decals,accuracy:'fixture'
},[],{textureSize:1024});

const signal={x:-131.295,z:206.0844,yaw:-1.3648272053064745,width:9.3};
const counts=(layer:StreetDetailLayer)=>['crossing-bed','zebra','stop'].map(kind=>
  (layer.group.getObjectByName('Street paint:'+kind) as T.InstancedMesh|undefined)?.count??0);

it('keeps the three signal paint batches together across both view radii, preserving the FPS owner',()=>{
  // The first Myslym Shyri approach is diagonal to the streaming grid.
  const details=buildRoadDetails({roads:[]},{signals:[signal]});
  const bed=details.decals.find(p=>p.kind==='crossing-bed')!;
  const at=(d:number)=>({x:bed.x+Math.cos(signal.yaw)*d,z:bed.z-Math.sin(signal.yaw)*d});
  for(const profile of ['street','racing','fps'] as const){
    const layer=new StreetDetailLayer({roads:[]},details,[],{profile});
    try{
      const all=profile==='fps'?[1,0,0]:[1,10,1];
      layer.update(1,at(99.8),true);expect(counts(layer)).toEqual(all);
      layer.update(2,at(100.2),true);expect(counts(layer)).toEqual([0,0,0]);
      layer.update(3,at(-219.8));expect(counts(layer)).toEqual(all);
      layer.update(4,at(-220.2));expect(counts(layer)).toEqual([0,0,0]);
    }finally{layer.dispose();}
  }
});

it('a clipped signal stripe removes its approach only, including the bed and stop line',()=>{
  const signals=[signal,{...signal,x:signal.x+30}];
  const original=buildRoadDetails({roads:[]},{signals});
  const last=original.decals.filter(p=>p.signal===0&&p.kind==='zebra').at(-1)!;
  const clip=(x:number,z:number)=>Math.hypot(x-last.x,z-last.z)<.01;
  const other=original.decals.filter(p=>p.signal===1);
  expect(other).toHaveLength(12);
  expect(buildRoadDetails({roads:[]},{signals,exclude:clip}).decals).toEqual(other);
  const groups=paintBatches(original.decals,[],clip);
  expect([...groups.values()].flat()).toEqual(other);
});

it('does not admit extra signal beds or stop lines when another full run exceeds the battery stripe budget',()=>{
  const signals=Array.from({length:48},(_,x)=>({x,z:0,width:8.8,yaw:0}));
  const layer=layerFor(buildRoadDetails({roads:[]},{signals}).decals);
  try{
    layer.update(1,{x:0,z:0},true);expect(counts(layer)).toEqual([44,396,44]);
    layer.update(2,{x:0,z:0});expect(counts(layer)).toEqual([48,432,48]);
  }finally{layer.dispose();}
});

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
