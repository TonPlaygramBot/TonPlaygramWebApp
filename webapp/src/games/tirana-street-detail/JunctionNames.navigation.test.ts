import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {JunctionNames} from './JunctionNames';
import type {JunctionNameRow} from './junctionNameData.mjs';

afterEach(()=>vi.restoreAllMocks());

function setup(labels?:[string,string][]){
  const print=vi.fn();
  const noop=()=>{};
  const ctx={
    measureText:(s:string)=>({width:19*s.length}),
    createLinearGradient:()=>({addColorStop:noop}),save:noop,restore:noop,translate:noop,
    fillRect:noop,strokeRect:noop,fillText:print,arc:noop,fill:noop,beginPath:noop,moveTo:noop,lineTo:noop,closePath:noop
  };
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const sites=Array.from({length:labels?.length??12},(_,i)=>{
    const [first,second]=labels?.[i]??['Rruga e Çelësave '+i,'Bulevardi Bajram Curri '+i];
    const row:JunctionNameRow=['source'+i,i*10,8,first,second,second?0:.7,second?Math.PI*.5:0];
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
  expect(near).toHaveBeenCalledWith(viewer,54,12);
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

it('keeps one correctly aligned plate on a short post and two on the original tall post',()=>{
  const {layer,tube,blades,atlas,print}=setup([['Rruga Myslym Shyri','Rruga Reshit Çollaku'],['Rruga Myslym Shyri','']]);
  layer.update({x:0,z:8},false);
  expect(tube.count).toBe(2);
  expect(blades.count).toBe(3);
  expect(print.mock.calls.filter(([s])=>s==='Myslym Shyri')).toHaveLength(1);
  expect(print.mock.calls.every(([s])=>s.length>0)).toBe(true);
  const matrix=new T.Matrix4();
  const tiles=blades.geometry.getAttribute('tile');
  expect([tiles.getX(0),tiles.getY(0)]).toEqual([tiles.getX(2),tiles.getY(2)]);
  for(const [index,y] of [2.585,3.195,2.585].entries()){
    blades.getMatrixAt(index,matrix);
    expect(matrix.elements[13]).toBeCloseTo(y,4);
  }
  expect(matrix.elements[12]).toBe(10);
  expect(matrix.elements[0]).toBeCloseTo(Math.cos(.7));
  expect(matrix.elements[2]).toBeCloseTo(-Math.sin(.7));
  tube.geometry.computeBoundingBox();
  for(const [index,top] of [3.526,2.916].entries()){
    tube.getMatrixAt(index,matrix);
    const box=tube.geometry.boundingBox!.clone().applyMatrix4(matrix);
    expect(box.min.y).toBeLessThan(0);
    expect(box.max.y).toBeCloseTo(top,4);
    expect(box.max.x-box.min.x).toBeLessThan(.26);
  }
  const version=atlas.version;
  layer.update({x:100,z:8},false);
  expect(blades.count).toBe(0);
  layer.update({x:99,z:8},false);
  expect(blades.count).toBe(1);
  expect(atlas.version).toBe(version);
  layer.dispose();
});

it('preserves unprefixed spellings, recognises Albanian street types and wraps long names at words',()=>{
  const {layer,print}=setup([
    ['Balla',''],['Abedin D. Çiçi',''],['Shëtitorja e Katedrales',''],['Sheshi Nënë Tereza',''],
    ['Rruga Haxhi Dede Reshat Bardhi',''],['Gjeneral Rrahman Parllaku','']
  ]);
  layer.update({x:20,z:8},false);
  const words=print.mock.calls.map(([s])=>s).filter(s=>s!=='TIRANË');
  for(const text of ['Balla','Abedin D. Çiçi','SHËTITORJA','e Katedrales','SHESHI','Nënë Tereza',
    'RRUGA','Haxhi Dede','Reshat Bardhi','Gjeneral','Rrahman Parllaku'])expect(words).toContain(text);
  expect(words).toHaveLength(11);
  layer.dispose();
});

it('fits more single plates in the same atlas while protecting existing pairs in a dense district',()=>{
  const names=Array.from({length:16},(_,i):[string,string]=>['Rruga '+i,'']);
  const {layer,tube,blades,atlas}=setup(names);
  layer.update({x:75,z:8},false);
  expect([tube.count,blades.count]).toEqual([12,12]);
  expect(atlas.image).toMatchObject({width:768,height:768});
  const version=atlas.version;
  layer.update({x:0,z:8},true);
  expect([tube.count,blades.count]).toEqual([6,6]);
  expect(atlas.version).toBe(version+1);
  layer.dispose();

  const dense=setup(names.map(([a],i)=>[a,i%2?'Sheshi '+i:'']));
  dense.layer.update({x:75,z:8},false);
  expect([dense.tube.count,dense.blades.count]).toEqual([8,16]);
  dense.layer.update({x:35,z:8},true);
  expect([dense.tube.count,dense.blades.count]).toEqual([4,8]);
  dense.layer.dispose();
});
