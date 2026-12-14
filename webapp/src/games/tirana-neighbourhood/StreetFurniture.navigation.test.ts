// @vitest-environment node
import * as T from 'three';
import {it,expect,vi} from 'vitest';
import {BENCHES} from './benchSites.mjs';
import {BENCH_FINISHES,BENCH_WIDTH,benchKit} from './BenchKits';
import {ParkFurniture} from './ParkFurniture';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {UrbanLighting} from '../tirana-environment/UrbanLighting';

vi.mock('./data.mjs',()=>({NEIGHBOURHOOD:{storefronts:[]}}));
vi.mock('../tirana-city-source/businessSignRegistry.mjs',()=>({BUSINESS_SIGNS:[]}));
vi.mock('../tirana-street-life/registry.mjs',()=>({STREET_LIFE:{storefronts:[]}}));
vi.mock('../tirana-environment/urbanLampRegistry.mjs',()=>({
  LAMPS:Array.from({length:40},(_,index)=>({x:index,z:0,height:6.4,style:'street-arm',yaw:.314}))
}));

it('preserves unique source IDs and builds six complete seat profiles',()=>{
  expect(new Set(BENCHES.map(b=>b[0])).size).toBe(BENCHES.length);
  expect(BENCHES.every(b=>b.length===7&&b.every(Number.isFinite)&&b[4]>=55&&b[4]<=196)).toBe(true);
  expect(BENCHES.length).toBeGreaterThan(2900);
  for(const [style,finish] of BENCH_FINISHES.entries()){
    expect(BENCHES.some(b=>b[5]===style)).toBe(true);
    const g=benchKit(style),bounds=g.boundingBox!;
    expect(g.getAttribute('position').array.every(Number.isFinite)).toBe(true);
    expect(bounds.max.x-bounds.min.x).toBeCloseTo(BENCH_WIDTH,3);
    expect(bounds.min.y).toBeCloseTo(0,3);
    expect(bounds.max.y>.7).toBe(!finish.endsWith('-flat'));
    g.dispose();
  }
});

it('shows a seat immediately at its mapped height and heading, respects the race ribbon and reclaims meshes',()=>{
  const [,x,z,yaw,w,style,pavement]=BENCHES[0];
  const layer=new ParkFurniture();
  layer.update({x,z},false);
  const instances=()=>layer.group.children as T.InstancedMesh[];
  const count=()=>instances().reduce((n,m)=>n+m.count,0);
  const first=instances()[0],matrix=new T.Matrix4();
  first.getMatrixAt(0,matrix);
  expect(first.name).toContain(BENCH_FINISHES[style]);
  expect(matrix.elements[13]).toBeCloseTo(groundHeight(x,z)+pavement/100,3);
  expect(matrix.elements[0]).toBeCloseTo(Math.cos(yaw)*w/100/BENCH_WIDTH,5);
  expect(count()).toBeLessThanOrEqual(48);
  layer.update({x,z},true);
  expect(count()).toBeLessThanOrEqual(24);
  expect(instances().every(m=>!m.castShadow)).toBe(true);
  layer.update({x:1e5,z:1e5},false);
  expect(count()).toBe(0);
  const release=vi.spyOn(first.geometry,'dispose');
  layer.dispose();layer.dispose();
  expect(release).toHaveBeenCalledTimes(1);
  const race=new ParkFurniture({track:{points:[[x-4,z],[x+4,z]],width:6}});
  expect(race.group.userData.sites).toBeLessThan(BENCHES.length);
  race.dispose();
});

it('swaps close lamp metalwork for the distant fixture without duplicating heads or adding emitters',()=>{
  const layer=new UrbanLighting();
  const count=(name:string)=>(layer.group.getObjectByName(name) as T.InstancedMesh).count;
  layer.update({x:0,z:0},0,false,{night:1});
  expect(count('Curved LED street arms')).toBe(32);
  expect(count('Street lamp arms and housings')).toBe(16);
  expect(count('Street lamp luminaires')).toBe(40);
  expect(layer.group.children.filter(n=>n instanceof T.PointLight)).toHaveLength(10);
  layer.update({x:0,z:0},1,true,{night:1});
  expect(count('Lamp pedestals')).toBe(12);
  layer.update({x:1000,z:1000},2,true);
  expect(count('Curved LED street arms')).toBe(0);
  const detail=layer.group.getObjectByName('Lamp pedestals') as T.InstancedMesh;
  const release=vi.spyOn(detail.geometry,'dispose');
  layer.dispose();layer.dispose();
  expect(release).toHaveBeenCalledTimes(1);
});
