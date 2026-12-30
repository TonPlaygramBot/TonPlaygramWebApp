import {lowRiseFinish,lowRiseFront} from '../tirana-neighbourhood/lowRiseFacade';
import {expect,test} from 'vitest';
import * as T from 'three';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {windowRows} from '../tirana-neighbourhood/buildingAppearance';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../tirana-environment/residentialYardData.mjs';
import {hash} from './placementCore.mjs';
import {facadeModules} from './facadeCore.mjs';
import {Roofline} from './Roofline';
import {rooflineLayout,type RoofEdge} from './rooflineLayout';

const sample=NEIGHBOURHOOD.buildings.find(b=>String(b.id)==='398662864');
const entrance=(b:typeof sample)=>facadeModules(b,{allowEstimatedHeight:true}).find(q=>q.model==='entrance_bay');
const door=entrance(sample)!;

test('a measured footprint and the existing pane grid control the fittings',()=>{
  const layout=rooflineLayout(sample,door),before=JSON.stringify(sample);
  expect(layout.length).toBeGreaterThanOrEqual(3);
  expect(layout).toEqual(rooflineLayout(sample,door));
  const row=windowRows(sample)[0],base=buildingGround(sample);
  const front=lowRiseFront(sample,lowRiseFinish(sample,[row]));
  let tubes=0,shades=0;
  for(const edge of layout){
    const e=facadeEdges(sample.p).find(q=>q.x===edge.x&&q.z===edge.z)!;
    expect(edge.width).toBeLessThan(e.length);
    expect(edge.y).toBeCloseTo(base+sample.h);
    expect(Math.sin(edge.yaw)).toBeCloseTo(e.nx,6);
    expect(Math.cos(edge.yaw)).toBeCloseTo(e.nz,6);
    for(const s of edge.shades){
      shades++;
      expect(Math.hypot(s.x-door.x,s.z-door.z)).toBeGreaterThan(1.58+s.width/2);
      expect(s.y-.384).toBeGreaterThan(base+row.y+row.height/2);
      expect(s.y+.072).toBeLessThan(edge.y);
      const u=(s.x-e.a[0])*e.ux+(s.z-e.a[1])*e.uz;
      expect(u).toBeGreaterThan(s.width/2);
      expect(e.length-u).toBeGreaterThan(s.width/2);
      const col=front&&front.start===e.a?u/front.pitch+front.inset:u/e.length*Math.floor(e.length/4);
      expect(col-Math.floor(col)).toBeCloseTo(.5,5);
    }
    if(edge.pipe){
      tubes++;
      expect(Math.hypot(edge.pipe.x-door.x,edge.pipe.z-door.z)).toBeGreaterThan(1.76);
      expect(Math.hypot(edge.pipe.x-e.x,edge.pipe.z-e.z)).toBeCloseTo(e.length/2-.32,4);
      expect(edge.pipe.y).toBe(edge.y);
      expect(edge.pipe.y-3.006*edge.pipe.height).toBeGreaterThan(base);
    }
  }
  expect(tubes).toBeGreaterThan(0);expect(shades).toBeGreaterThan(0);
  expect(JSON.stringify(sample)).toBe(before);
});

test('roof owners, regional kits, race surfaces and commercial fronts take precedence',()=>{
  const yardOwners=new Set(RESIDENTIAL_YARD_ROWS.map(row=>row[7]));
  const owner=NEIGHBOURHOOD.buildings.find(b=>yardOwners.has(hash(String(b.id))));
  for(const reserved of [
    owner,{...sample,eastern:true},{...sample,roofShape:'hipped'},{...sample,roofHeight:.3},
    {...sample,name:'retained'}, {...sample,h:6.4}, {...sample,part:true},
    {...sample,p:[[1300,450],[1322,450],[1322,466],[1300,466]]},
    ...['shop','tourism','roof:shape','roof:colour','historic','building:material','government']
      .map(k=>({...sample,tags:{...sample.tags,[k]:'yes'}}))
  ])expect(rooflineLayout(reserved)).toEqual([]);
  expect(rooflineLayout(sample,door,()=>true)).toEqual([]);
  const edge=rooflineLayout(sample,door)[0];
  const x=edge.x+Math.cos(edge.yaw)*(edge.width/2-.1)+Math.sin(edge.yaw)*.29;
  const z=edge.z-Math.sin(edge.yaw)*(edge.width/2-.1)+Math.cos(edge.yaw)*.29;
  const left=rooflineLayout(sample,door,(cx,cz,r)=>Math.hypot(cx-x,cz-z)<=r);
  expect(left.some(p=>p.x===edge.x&&p.z===edge.z)).toBe(false);
});

test('nearby batches keep their triangle, draw and disposal limits in both quality profiles',()=>{
  const group=new T.Group(),layer=new Roofline(group);
  const template=rooflineLayout(sample,door).find(p=>p.pipe&&p.shades.length)!;
  const edges=Array.from({length:115},(_,i):RoofEdge=>({...template,x:i*.1,z:0,profile:i%2?1:0}));
  const batches=group.children as T.InstancedMesh[];
  expect(batches).toHaveLength(4);
  for(const m of batches){
    const g=m.geometry,n=g.getAttribute('normal');
    expect(Array.from(n.array).every(Number.isFinite)).toBe(true);
    for(let i=0;i<n.count;i+=3)expect(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))).toBeCloseTo(1,4);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.z).toBeLessThan(.81);
    expect(g.boundingBox!.max.y).toBeLessThanOrEqual(.32);
  }
  for(const battery of [false,true]){
    layer.update([...edges].reverse(),{x:0,z:0},battery);
    expect(batches.map(m=>m.count)).toEqual(battery?[12,12,7,8]:[36,36,22,24]);
    const count=batches.reduce((n,m)=>n+m.count*m.geometry.getAttribute('position').count/3,0);
    expect(count).toBeLessThanOrEqual(battery?4000:12200);
    expect(batches[0].instanceMatrix.getX(0)).toBeCloseTo(Math.cos(template.yaw)*template.width,4);
    expect(batches.every(m=>Array.from(m.instanceMatrix.array).every(Number.isFinite))).toBe(true);
  }
  layer.update(edges,{x:500,z:500},false);
  expect(batches.every(m=>!m.count&&!m.visible)).toBe(true);
  let released=0;
  batches.forEach(m=>m.geometry.addEventListener('dispose',()=>released++));
  layer.dispose();expect(released).toBe(4);expect(group.children).toHaveLength(0);
});

test('count eligible roof edges on the actual shared map, before route or camera culling',()=>{
  const cells=new Set<string>(),streets=new Set<string>();
  const profiles=[0,0];
  let buildings=0,shades=0,pipes=0,fitted=0,district=0,iron=0,flowers=0;
  for(const b of NEIGHBOURHOOD.buildings){
    if(!b.neighbourhood||b.h>4.45)continue;
    const edges=rooflineLayout(b,entrance(b));
    if(!edges.length)continue;
    buildings++;
    const ring:number[][]=b.p;
    const x=ring.reduce((n,p)=>n+p[0]/ring.length,0),z=ring.reduce((n,p)=>n+p[1]/ring.length,0);
    cells.add(Math.floor(x/960)+':'+Math.floor(z/960));
    if(b.tags['addr:street'])streets.add(b.tags['addr:street']);
    if(edges.some(e=>e.sills.length)){
      fitted++;
      if(Math.hypot(x-959.78,z-181.98)<=800)district++;
    }
    for(const e of edges){
      for(const p of e.sills)if(p.design===1)flowers++;else iron++;
      profiles[e.profile]++;shades+=e.shades.length;
      if(e.pipe)pipes++;
    }
  }
  console.log({buildings,profiles,pipes,shades,cells:cells.size,streets:streets.size,fitted,district,iron,flowers});
  expect(fitted).toBeGreaterThan(19000);expect(district).toBeGreaterThan(250);
  expect(iron).toBeGreaterThan(110000);expect(flowers).toBeGreaterThan(68000);
  expect(buildings).toBeGreaterThan(19000);expect(streets.size).toBeGreaterThan(150);
  expect(cells.size).toBeGreaterThan(72);expect(profiles.every(n=>n>40000)).toBe(true);
  expect(shades).toBeGreaterThan(90000);expect(pipes).toBeGreaterThan(48000);
},30000);

test('keeps roof lips but clears pipe runs, sills and shades across a registered shopfront',()=>{
  const original=rooflineLayout(sample,door);
  const selected=original.find(e=>e.pipe)!;
  expect(selected.pipe).toBeDefined();
  const shop=(host:string|number,_x:number,_z:number,nx:number,nz:number)=>
    host===sample.id&&nx*Math.sin(selected.yaw)+nz*Math.cos(selected.yaw)>.999;
  const adjusted=rooflineLayout(sample,door,undefined,undefined,shop);
  expect(adjusted).toHaveLength(original.length);
  for(const [i,e] of adjusted.entries()){
    if(Math.cos(e.yaw-selected.yaw)>.999){
      expect(e.pipe).toBeUndefined();
      expect(e.shades).toHaveLength(0);
      expect(e.sills).toHaveLength(0);
    }else expect(e).toEqual(original[i]);
  }
});
