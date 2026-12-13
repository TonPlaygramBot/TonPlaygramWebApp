// @vitest-environment node
import * as T from 'three';
import {expect,test} from 'vitest';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import {facadeModules} from './facadeCore.mjs';
import {apartmentMounts} from './apartmentMounts';
import {roomCode} from './homeWindows';
import {UpperShades} from './UpperShades';
import {shadeFor,type ShadeBay} from './upperShadeMounts';

const house=NEIGHBOURHOOD.buildings.find(b=>b.id==='550669242');
const bays=facadeModules(house,{allowEstimatedHeight:true});
const free:ShadeBay[]=[];
const fittings=apartmentMounts(house,bays,p=>free.push(p));

test('available lintels preserve the installed shutters, trays, AC and balconies',()=>{
  expect(fittings).toEqual(apartmentMounts(house,bays));
  expect(free.length).toBeGreaterThan(1);
  expect(new Set(free).size).toBe(free.length);
  const reserved=new Set(fittings.filter(f=>f.fitting==='shutters').map(f=>f.bay));
  for(const p of free){
    expect(reserved.has(p)).toBe(false);
    expect(p.model).toBe('window_bay');
    expect(p.flat?.sill).toBe(true);
    expect(p.flat?.row).toBeGreaterThan(0);
    expect(bays[bays.indexOf(p)+1]?.model).not.toBe('air_conditioner');
    expect(roomCode(p)%4).not.toBe(1);
    expect(shadeFor(p)).toEqual(shadeFor({...p}));
    expect(shadeFor({...p,buildingId:Array.from(CIVIC_EXTERIORS.keys())[0]})).toBeUndefined();
  }
  for(const override of [{part:true},{name:'Preserve'}, {tags:{...house.tags,shop:'yes'}}]){
    let count=0;
    apartmentMounts({...house,...override},bays,()=>count++);
    expect(count).toBe(0);
  }
});

test('both shades follow the actual host matrix with bounded coverage and release their buffers',()=>{
  const group=new T.Group(),layer=new UpperShades(group);
  const batch=group.children as T.InstancedMesh[];
  expect(batch.length).toBe(2);
  for(const p of free)layer.register(p);
  const matrix=new T.Matrix4(),loaded=new T.Matrix4();
  for(const battery of [true,false]){
    layer.reset();
    for(const type of [0,1]){
      const p=free.find(b=>shadeFor(b)?.kind===type&&b.y<20)!;
      const side=(d:number)=>({x:p.x+Math.sin(p.yaw)*d,z:p.z+Math.cos(p.yaw)*d});
      matrix.makeRotationY(p.yaw).scale(new T.Vector3(p.scaleX,p.scaleY,1)).setPosition(p.x,p.y,p.z);
      layer.include(p,matrix,side(-3),battery);
      layer.include(p,matrix,side(113),battery);
      expect(batch[type].count).toBe(0);
      for(let i=0;i<44;i++)layer.include(p,matrix,side(4),battery);
      batch[type].getMatrixAt(0,loaded);
      expect(loaded.elements).toEqual(Array.from(new Float32Array(matrix.elements)));
      expect(batch[type].geometry.getAttribute('extension').getX(0)).toBeCloseTo(shadeFor(p)!.depth);
    }
    layer.flush();
    expect(batch.map(b=>b.count)).toEqual(battery?[9,7]:[30,24]);
    const tris=batch.reduce((n,b)=>n+b.count*b.geometry.getAttribute('position').count/3,0);
    expect(tris).toBeLessThanOrEqual(battery?2050:6800);
  }
  layer.reset();layer.flush();
  const disposals=new Set();
  for(const b of batch){
    expect(b.visible).toBe(false);
    const g=b.geometry;
    g.computeBoundingBox();
    const {min,max}=g.boundingBox!;
    expect(min.y).toBeGreaterThan(.16);
    expect(max.y).toBeLessThan(1);
    expect(max.z).toBeLessThan(1.09);
    expect(min.z).toBeGreaterThan(-.065);
    const n=g.getAttribute('normal');
    for(let i=0;i<n.count;i+=3)expect(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))).toBeCloseTo(1,4);
    b.addEventListener('dispose',()=>disposals.add(b));
    g.addEventListener('dispose',()=>disposals.add(g));
    (b.material as T.Material).addEventListener('dispose',()=>disposals.add(b.material));
  }
  layer.dispose();
  expect(disposals.size).toBe(5);
  expect(group.children.length).toBe(0);
});

test('measure physical window coverage on the shared source map',()=>{
  let buildings=0;
  const byDesign=[0,0],depths=new Set(),streets=new Set(),cells=new Set();
  for(const b of NEIGHBOURHOOD.buildings){
    if(!['apartments','residential'].includes(b.tags?.building))continue;
    let count=0;
    apartmentMounts(b,facadeModules(b,{allowEstimatedHeight:true}),p=>{
      const s=shadeFor(p);
      if(!s)return;
      byDesign[s.kind]++;depths.add(s.depth);count++;
    });
    if(!count)continue;
    buildings++;
    if(b.tags['addr:street'])streets.add(b.tags['addr:street']);
    const ring:number[][]=b.p;
    const x=ring.reduce((s,v)=>s+v[0]/ring.length,0),z=ring.reduce((s,v)=>s+v[1]/ring.length,0);
    cells.add(Math.floor(x/960)+':'+Math.floor(z/960));
  }
  console.log({buildings,byDesign,streets:streets.size,cells:cells.size});
  expect(buildings).toBeGreaterThan(230);
  expect(byDesign[0]).toBeGreaterThan(9000);
  expect(byDesign[1]).toBeGreaterThan(5900);
  expect(depths.size).toBe(3);
  expect(cells.size).toBeGreaterThan(24);
},30000);
