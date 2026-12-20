import { afterEach, expect, it, vi } from 'vitest';
import * as T from 'three';
import { WORLD } from '../shared/centralWorld.mjs';
import { facadeEdges, frontage, segmentDistance } from '../../tirana-city-source/sourceCore.mjs';
import { ADDITIONAL_COMMERCIAL_FRONTAGES } from '../../tirana-street-life/additionalCommercialFrontages.mjs';
import { landmarkDetails } from '../../tirana-city-source/LandmarkDetails';
import { REFERENCE_BUILDINGS } from '../../tirana-city-source/profiles.mjs';
import { createToptaniFrontages } from './toptaniFrontages';

const mall=WORLD.buildings.find(b=>b.id==='177186612')!;
const edges=facadeEdges(mall.p);
afterEach(()=>vi.restoreAllMocks());

function preview(){
  const fillText=vi.fn();
  const context={
    fillText,fillRect(){},beginPath(){},rect(){},clip(){},save(){},restore(){},translate(){},
    moveTo(){},lineTo(){},arc(){},transform(){},closePath(){},fill(){},
    createLinearGradient:()=>({addColorStop(){}})
  };
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const layer=createToptaniFrontages();
  const mesh=layer.group.children[0] as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>;
  return {...layer,mesh,labels:fillText.mock.calls.map(call=>call[0])};
}

it('covers the real Murat Toptani and Bush elevations around the corner, outside the shared sill line',()=>{
  const {mesh,dispose}=preview(),p=mesh.geometry.getAttribute('position');
  expect(mesh.geometry.index!.count/3).toBeLessThan(8000);
  const points=Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i));
  expect(points.every(v=>Number.isFinite(v.length())&&v.y>=0&&v.y<=mall.h)).toBe(true);
  for(const edge of edges.slice(0,20)){
    const covers=(v:T.Vector3)=>{
      const d=(v.x-edge.a[0])*edge.nx+(v.z-edge.a[1])*edge.nz;
      return Math.abs(d-.84)<.001&&segmentDistance(v.x,v.z,edge.a,edge.b)<.91;
    };
    expect(points.some(v=>v.y<.22&&covers(v))).toBe(true);
    expect(points.some(v=>v.y>mall.h-1&&covers(v))).toBe(true);
  }
  dispose();
});

it('uses the three commercial projections and one existing mall name, all facing the street',()=>{
  const {mesh,labels,dispose}=preview();
  const expected=[
    'commercial-frontage/node/6841226789','commercial-frontage/node/12104235543','commercial-frontage/node/3878115691'
  ].map(id=>ADDITIONAL_COMMERCIAL_FRONTAGES.find(s=>s.id===id)!);
  expect(expected.length).toBe(3);
  expect(labels).toEqual([...expected.map((s,i)=>i===0?s.name!.toUpperCase():s.name),mall.name.split(' ')[0].toUpperCase()]);
  const e=frontage({footprint:mall.p,anchor:null} as any,WORLD.roads)!;
  const p=mesh.geometry.getAttribute('position'),uv=mesh.geometry.getAttribute('uv');
  const signs=[];
  for(let i=0;i<p.count;i+=4){
    if(uv.getY(i)>.5||uv.getY(i)<.02)continue;
    const tile=(uv.getX(i)>.5?1:0)+(uv.getY(i)<.25?2:0);
    const s=tile===3?{...e,width:14.2}:expected[tile];
    const dx=p.getX(i+1)-p.getX(i),dz=p.getZ(i+1)-p.getZ(i);
    expect(dx*Math.cos(s.yaw)-dz*Math.sin(s.yaw)).toBeCloseTo(s.width,3);
    const x=p.getX(i)+dx*.5,z=p.getZ(i)+dz*.5;
    // Projecting commercial plates are 10 cm proud of the saved mount.
    const offset=tile===3?1.62:.10;
    if(tile===3){
      expect(p.getY(i)).toBeLessThan(6);
      expect(p.getY(i+2)).toBeGreaterThan(8);
    }
    expect(x).toBeCloseTo(s.x+Math.sin(s.yaw)*offset,2);
    expect(z).toBeCloseTo(s.z+Math.cos(s.yaw)*offset,2);
    signs.push(tile);
  }
  expect(signs.sort()).toEqual([0,1,2,3]);
  dispose();
});

it('adds one opaque draw with one static atlas and releases all resources on repeated teardown',()=>{
  const {mesh,group,dispose}=preview();
  const scene=new T.Scene();
  scene.add(group);
  expect(group.children).toHaveLength(1);
  expect(mesh.material.transparent).toBe(false);
  expect((mesh.material.map!.image as HTMLCanvasElement).width).toBe(1024);
  const spies=[mesh.geometry,mesh.material,mesh.material.map!].map(v=>vi.spyOn(v,'dispose'));
  dispose();
  dispose();
  expect(scene.children).toHaveLength(0);
  for(const spy of spies)expect(spy).toHaveBeenCalledTimes(1);
});

it('keeps the shared mall sills within each curved corner segment',()=>{
  let bays=0;
  landmarkDetails(REFERENCE_BUILDINGS[mall.id],edges,mall.h,()=>{},()=>{},(edge,_colour,u,_y,w,_h,depth)=>{
    if(depth!==.8)return;
    bays++;
    expect(u-w/2).toBeGreaterThan(0);
    expect(u+w/2).toBeLessThan(edge.length);
  },{x:0,z:0});
  expect(bays).toBeGreaterThan(100);
});
