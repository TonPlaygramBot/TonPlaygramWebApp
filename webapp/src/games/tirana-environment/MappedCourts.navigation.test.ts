// @vitest-environment node
import * as T from 'three';
import {expect,it} from 'vitest';
import {MappedCourts,overCourt} from './MappedCourts';
import {COURTS} from './courtSites.mjs';
import {courtKit} from './courtEquipment';
import {courtStyle,drawCourt} from './courtPaint';
import {cloudMap} from './skyDome';

it('masks every rotated patch at park edges, including its corners',()=>{
  for(const {x,z,w,d,yaw} of COURTS)for(const u of [-w/2,w/2])for(const v of [-d/2,d/2]){
    expect(overCourt(x+u*Math.cos(yaw)+v*Math.sin(yaw),z-u*Math.sin(yaw)+v*Math.cos(yaw),.02)).toBe(true);
  }
  expect(overCourt(5e4,5e4,1)).toBe(false);
});

it('rejects racing overlaps before placing either paint or kit',()=>{
  const target=COURTS[0];
  const empty=new MappedCourts((x,z,r)=>Math.hypot(x-target.x,z-target.z)<=r+350);
  empty.update(target);
  expect(empty.group.children.length).toBe(0);
  empty.dispose();
});

it('co-locates kit with the mapped area, caps batches and releases shared geometry once',()=>{
  const layer=new MappedCourts(),m=new T.Matrix4();
  const meshes=()=>layer.group.children as T.InstancedMesh[];
  const fixtures=new Set<T.BufferGeometry>();
  for(const court of COURTS){
    layer.update(court);
    for(const mesh of meshes()){
      expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
      fixtures.add(mesh.geometry);
    }
    const floor=meshes().find(v=>v.name==='Tirana · pitch '+courtStyle(court))!;
    expect(floor.visible).toBe(true);
    floor.getMatrixAt(0,m);
    expect(m.elements[12]).toBeCloseTo(court.x,2);
    expect(m.elements[14]).toBeCloseTo(court.z,2);
    const kit=meshes().find(v=>v.name.includes('fittings')&&v.visible&&v.count>0)!;
    expect(kit.castShadow).toBe(true);
    layer.update(court,true);
    expect(meshes().filter(v=>v.visible).every(v=>!v.castShadow)).toBe(true);
    expect(meshes().filter(v=>v.name.includes('pitch')).reduce((n,v)=>n+v.count,0)).toBeLessThanOrEqual(8);
  }
  expect(fixtures.size).toBe(5);
  let disposed=0;
  fixtures.forEach(g=>g.addEventListener('dispose',()=>disposed++));
  layer.update({x:5e4,z:5e4});
  expect(meshes().some(v=>v.visible)).toBe(false);
  layer.dispose();layer.dispose();layer.update(COURTS[0]);
  expect(disposed).toBe(5);
  expect(layer.group.children.length).toBe(0);
});

it('keeps the court fittings grounded with bounded geometry',()=>{
  for(const kind of ['basket','goal','volley','tennis'] as const){
    const g=courtKit(kind);
    expect(g.boundingBox!.min.y).toBeGreaterThan(-.02);
    expect(g.boundingBox!.max.y).toBeLessThan(4.1);
    expect(g.index!.count/3).toBeLessThan(2300);
    expect(g.getAttribute('position').count).toBe(g.getAttribute('color').count);
    g.dispose();
  }
});

it('draws each mapped surface with finite linework and matched state saves',()=>{
  for(const style of new Set(COURTS.map(courtStyle))){
    let depth=0,strokes=0;
    const ctx=new Proxy({canvas:{width:512,height:1024}},{
      get(target,name){
        if(name==='canvas')return target.canvas;
        return (...args:number[])=>{
          if(name==='save')depth++;
          if(name==='restore')depth--;
          if(name==='stroke'||name==='strokeRect')strokes++;
          if(name!=='setLineDash')expect(args.every(Number.isFinite)).toBe(true);
        };
      }
    });
    drawCourt(ctx as unknown as CanvasRenderingContext2D,style);
    expect(depth).toBe(0);
    expect(strokes).toBeGreaterThan(0);
  }
});

it('shares the CPU sky tile across independent GPU lifetimes with filtered repeating edges',()=>{
  const a=cloudMap(),b=cloudMap();
  expect(a).not.toBe(b);
  expect(a.image.data).toBe(b.image.data);
  expect(a.image.data?.length).toBe(128*128);
  expect(new Set(a.image.data).size).toBeGreaterThan(80);
  expect(a.wrapS).toBe(T.RepeatWrapping);
  expect(a.wrapT).toBe(T.RepeatWrapping);
  expect(a.generateMipmaps).toBe(true);
  a.dispose();b.dispose();
});
