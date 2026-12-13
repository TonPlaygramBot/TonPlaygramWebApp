import { expect, it } from 'vitest';
import * as T from 'three';
import { refineSurface } from './refineSurface';
import { createRaceSurfaceGeometry } from '../kartroyale/RaceSurface';
import { flowSurface } from '../tirana-environment/RiverSurface';
import { bankGeometry, surfaceGeometry } from '../tirana-environment/riverGeometry';

function inspect(geometry:T.BufferGeometry) {
  const p=geometry.getAttribute('position');
  let area=0, longest=0;
  const at=(i:number)=>geometry.index?.getX(i)??i;
  for(let i=0;i<(geometry.index?.count??p.count);i+=3){
    const a=at(i),b=at(i+1),c=at(i+2);
    area+=((p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))-(p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a)))*.5;
    for(const [u,v] of [[a,b],[b,c],[c,a]]){
      longest=Math.max(longest,Math.hypot(p.getX(u)-p.getX(v),p.getZ(u)-p.getZ(v)));
    }
  }
  return {area,longest};
}

it('retains holes and shares inserted vertices on the seam between adjoining faces',()=>{
  const shape=surfaceGeometry([[[0,0],[92,0],[92,80],[0,80]],[[10,10],[10,40],[28,40],[28,10]]],.075);
  const area=inspect(shape).area;
  expect(refineSurface(shape)).toBe(shape);
  expect(inspect(shape).area).toBeCloseTo(area,4);
  expect(inspect(shape).longest).toBeLessThanOrEqual(15);
  const mesh=new T.Mesh(shape,new T.MeshBasicMaterial());
  const above=(x:number,z:number)=>new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0)).intersectObject(mesh);
  expect(above(13,18)).toHaveLength(0);
  expect(above(13,46)[0].point.y).toBeCloseTo(.075);
  const pos=shape.getAttribute('position');
  const vertices=new Set<string>();
  for(let i=0;i<pos.count;i++)vertices.add([pos.getX(i),pos.getZ(i)].join('/'));
  expect(vertices.size).toBe(pos.count);
  // A reload at the same density is allocation-free for the GPU buffers.
  expect(refineSurface(shape).getAttribute('position')).toBe(pos);
  shape.dispose();mesh.material.dispose();
});

it('keeps channel UVs, water level and continuous flow on indexed and triangle-list meshes',()=>{
  const path={id:'stream',line:[[0,0],[0,120]],width:8,lana:true};
  const water=flowSurface(path,-2.85,-3.35,-1.6,32);
  const bank=bankGeometry(path,4,-3.35,6,-1.6,-2.85);
  for(const geometry of [water,bank]){
    const before=inspect(geometry);
    refineSurface(geometry);
    expect(inspect(geometry).area).toBeCloseTo(before.area,4);
    expect(inspect(geometry).longest).toBeLessThanOrEqual(15);
    const {position:p,riverFlow,linerWaterLevel}=geometry.attributes;
    for(let i=0;i<p.count;i++){
      if(riverFlow){
        expect(riverFlow.getY(i)).toBeCloseTo(p.getZ(i)+32);
        expect(riverFlow.getZ(i)).toBe(1);
      }else{
        expect(linerWaterLevel.getX(i)).toBeCloseTo(-2.85);
        expect(p.getY(i)).toBeCloseTo(-3.35+(p.getX(i)-4)*.875);
      }
    }
    geometry.dispose();
  }
});

it('keeps the race ribbon and interpolates wear as floats between mitered sides',()=>{
  const track={width:12,points:[{x:0,z:0},{x:0,z:80,width:9.3},{x:80,z:80},{x:80,z:0}]} as Parameters<typeof createRaceSurfaceGeometry>[0];
  const ribbon=createRaceSurfaceGeometry(track), area=inspect(ribbon).area;
  const original=ribbon.getAttribute('position').count;
  refineSurface(ribbon,8);
  const {position:p,raceWear:wear,uv}=ribbon.attributes;
  expect(inspect(ribbon).area).toBeCloseTo(area,2);
  expect(inspect(ribbon).longest).toBeLessThanOrEqual(8.001);
  expect(p.count).toBeGreaterThan(original);
  expect(wear.array).toBeInstanceOf(Float32Array);
  expect(wear.array.some(value=>value%1!==0)).toBe(true);
  for(let i=0;i<p.count;i++){
    expect(uv.getX(i)*5).toBeCloseTo(p.getX(i),4);
    expect(uv.getY(i)*5).toBeCloseTo(p.getZ(i),4);
  }
  ribbon.dispose();
});

it('keeps the original complete surface when the source exceeds the bounded subdivision depth',()=>{
  const geometry=new T.PlaneGeometry(1e13,20).rotateX(-Math.PI/2);
  const position=geometry.getAttribute('position'),index=geometry.index;
  refineSurface(geometry);
  expect(geometry.getAttribute('position')).toBe(position);
  expect(geometry.index).toBe(index);
  geometry.dispose();
});
