import {lowRiseFinish,lowRiseFront} from '../tirana-neighbourhood/lowRiseFacade';
import {expect,test} from 'vitest';
import * as T from 'three';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {windowRows} from '../tirana-neighbourhood/buildingAppearance';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {regionalWindowBayDimensions,regionalWindowHeight} from '../tirana-neighbourhood/wallWindows.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {facadeModules} from './facadeCore.mjs';
import {rooflineLayout,type Sill} from './rooflineLayout';
import {WindowSills} from './WindowSills';

const house=NEIGHBOURHOOD.buildings.find(b=>String(b.id)==='928993254');
const door=facadeModules(house,{allowEstimatedHeight:true}).find(p=>p.model==='entrance_bay')!;
const edges=rooflineLayout(house,door);

test('physical surrounds track the mapped pane grid on a diagonal wall and clear doors, shades and pipes',()=>{
  const {y,height}=windowRows(house)[0],base=buildingGround(house);
  const profile=cityFacadeCharacter(house);
  const front=lowRiseFront(house,lowRiseFinish(house,windowRows(house)));
  const designs=new Set<number>();
  expect(edges).toEqual(rooflineLayout(house,door));
  for(const edge of edges){
    const e=facadeEdges(house.p).find(q=>q.x===edge.x&&q.z===edge.z)!;
    const entry=front?.start===e.a?front:undefined;
    const {columns,glassWidth}=entry??regionalWindowBayDimensions(e.length,profile);
    for(const p of edge.sills){
      designs.add(p.design);
      const u=(p.x-e.a[0])*e.ux+(p.z-e.a[1])*e.uz;
      const bay=entry?u/entry.pitch+entry.inset:u/e.length*columns;
      expect(bay-Math.floor(bay)).toBeCloseTo(.5,5);
      expect(p.width).toBeCloseTo(glassWidth);
      expect(p.height).toBeCloseTo(regionalWindowHeight(height,profile));
      expect(p.y).toBeCloseTo(base+y);
      expect(p.y-.562*p.height).toBeGreaterThan(base);
      expect((p.x-e.x)*e.nx+(p.z-e.z)*e.nz).toBeCloseTo(0);
      expect(Math.hypot(p.x-door.x,p.z-door.z)).toBeGreaterThan(1.59+.606*p.width);
      if(edge.pipe)expect(Math.hypot(p.x-edge.pipe.x,p.z-edge.pipe.z)).toBeGreaterThan(.18+.606*p.width);
      for(const shade of edge.shades)expect(p.y+.569*p.height).toBeLessThan(shade.y-.384*shade.height);
    }
  }
  expect(designs.size).toBe(2);
  expect(rooflineLayout(house,door,()=>true)).toEqual([]);
  // Untagged proxy on the map with a separate school/civic owner.
  expect(rooflineLayout({...house,id:'318665809'})).toEqual([]);
  expect(rooflineLayout({...house,tags:{...house.tags,amenity:'school'}})).toEqual([]);
});

test('both meshes stay finite, bounded and nearest first across quality changes, cull rear walls and dispose',()=>{
  const group=new T.Group(),layer=new WindowSills(group);
  const meshes=group.children as T.InstancedMesh[];
  const sills=Array.from({length:80},(_,i):Sill=>({...edges[0].sills[0],x:0,z:-i*.5,yaw:0,design:i%2?1:0})).reverse();
  const wall={...edges[0],x:0,z:0,yaw:0,sills};
  expect(meshes.length).toBe(2);
  const disposed=new Set();
  for(const m of meshes){
    const g=m.geometry;
    const n=g.getAttribute('normal');
    for(let i=0;i<n.count;i+=3)expect(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))).toBeCloseTo(1,4);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.z).toBeLessThan(.4);
    expect(g.boundingBox!.min.z).toBeGreaterThan(0);
    expect(g.boundingBox!.max.x).toBeLessThan(.61);
    expect(g.boundingBox!.min.x).toBeGreaterThan(-.61);
    expect(g.getAttribute('paint').count).toEqual(n.count);
    m.addEventListener('dispose',()=>disposed.add(m));
    g.addEventListener('dispose',()=>disposed.add(g));
    (m.material as T.Material).addEventListener('dispose',()=>disposed.add(m.material));
  }
  for(const battery of [true,false]){
    layer.update([wall],{x:0,z:1},battery);
    expect(meshes.map(m=>m.count)).toEqual(battery?[8,4]:[24,13]);
    expect(meshes.reduce((n,m)=>n+m.count*m.geometry.getAttribute('position').count/3,0)).toBeLessThan(battery?3200:9800);
    expect(meshes.every(m=>Array.from(m.instanceMatrix.array).every(Number.isFinite))).toBe(true);
    expect(meshes[0].instanceMatrix.array[14]).toBeCloseTo(0);
    expect(meshes[1].instanceMatrix.array[14]).toBeCloseTo(-.5);
    for(const z of [-1,battery?25:47]){
      layer.update([wall],{x:0,z},battery);
      expect(meshes.every(m=>m.count===0&&!m.visible)).toBe(true);
    }
  }
  layer.dispose();
  expect(group.children).toHaveLength(0);
  expect(disposed.size).toBe(5);
});
