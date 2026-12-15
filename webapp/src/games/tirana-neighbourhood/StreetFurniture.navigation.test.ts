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

it('uses a shared satin finish only on the two painted bench profiles',()=>{
  const layer=new ParkFurniture();
  const surfaces=BENCH_FINISHES.map((finish,index)=>{
    const [,x,z]=BENCHES.find(row=>row[5]===index)!;
    layer.update({x,z},false);
    const mesh=layer.group.getObjectByName('Mapped bench · '+finish) as T.InstancedMesh;
    expect(mesh.count).toBeGreaterThan(0);
    return mesh.material as T.MeshStandardMaterial;
  });
  const [wood,flatWood,stone,flatStone,metal,flatMetal]=surfaces;
  expect(new Set([wood,flatWood,stone,flatStone]).size).toBe(1);
  expect(metal).toBe(flatMetal);
  expect(metal.roughness).toBeLessThan(wood.roughness);
  expect(metal.metalness).toBeGreaterThan(wood.metalness);
  expect(metal.map).toBeNull();
  expect(metal.vertexColors).toBe(true);
  expect(layer.group.children).toHaveLength(BENCH_FINISHES.length);
  const release=vi.spyOn(metal,'dispose');
  layer.dispose();layer.dispose();
  expect(release).toHaveBeenCalledTimes(1);
});

it('keeps graphite faces and reflections consistent across street lamp detail levels',()=>{
  const layer=new UrbanLighting();
  const mesh=(name:string)=>layer.group.getObjectByName(name) as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
  try{
    const near=mesh('Curved LED street arms'),far=mesh('Street lamp arms and housings');
    const pedestal=mesh('Lamp pedestals');
    expect(pedestal.material).toBe(near.material);
    expect(near.material.metalness).toBe(far.material.metalness);
    expect(near.material.roughness).toBe(far.material.roughness);
    expect(far.material.metalness).toBeLessThan(.3);
    const {position,normal,color}=near.geometry.attributes;
    let checked=0;
    for(let i=0;i<position.count;i++){
      // Outermost sides of the existing rectangular graphite housing.
      if(Math.abs(position.getZ(i))<.15||Math.abs(normal.getZ(i))<.99)continue;
      const tint=new T.Color().fromBufferAttribute(color,i).multiply(near.material.color);
      expect(tint.getHex()).toBe(far.material.color.getHex());
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
    const base=pedestal.geometry.attributes;
    // Two ends of the same tapered graphite skirt.
    const end=(y:number)=>Array.from({length:base.position.count},(_,i)=>i).find(i=>
      Math.abs(base.position.getY(i)-y)<.001&&Math.abs(base.normal.getY(i))<.05)!;
    expect(base.color.getY(end(.02))).toBeLessThan(base.color.getY(end(.34)));
  }finally{layer.dispose();}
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

it('keeps static lamp transforms on the GPU while time, light and nearest-first ordering change',()=>{
  const layer=new UrbanLighting();
  const meshes=layer.group.children.filter((n):n is T.InstancedMesh=>n instanceof T.InstancedMesh);
  const lamps=layer.group.children.filter((n):n is T.PointLight=>n instanceof T.PointLight);
  const versions=()=>meshes.map(m=>m.instanceMatrix.version);
  try{
    layer.update({x:0,z:0},0,false,{night:0,daylight:1,hour:12});
    const first=versions();
    expect(lamps[0].intensity).toBe(0);
    for(let i=1;i<=60;i++)layer.update({x:0,z:0},i/3,false,{night:1,daylight:0,hour:23});
    expect(versions()).toEqual(first);
    expect(lamps[0].intensity).toBeGreaterThan(0);
    const initial=lamps[0].position.x;
    // The closest emitter changes, while the same 32 poles remain detailed.
    layer.update({x:12,z:0},21,false,{night:1});
    expect(versions()).toEqual(first);
    expect(lamps[0].position.x-initial).toBeCloseTo(12);
  }finally{layer.dispose();}
});

it('streams changed slots before a draw and handles cuts, battery changes and restart',()=>{
  const layer=new UrbanLighting(pointX=>pointX===7);
  const mesh=(name:string)=>layer.group.getObjectByName(name) as T.InstancedMesh;
  const bases=mesh('Lamp pedestals'),poles=mesh('Tapered street lamp poles');
  const xs=()=>Array.from({length:bases.count},(_,i)=>bases.instanceMatrix.array[16*i+12]).sort((a,b)=>a-b);
  try{
    layer.update({x:0,z:0},5,true);
    expect(xs()).toEqual([0,1,2,3,4,5,6,8,9,10,11,12]);
    bases.instanceMatrix.clearUpdateRanges();
    const unchanged=poles.instanceMatrix.version;
    layer.update({x:9,z:0},5.01,true);
    layer.update({x:10,z:0},5.4,true);
    expect(poles.instanceMatrix.version).toBe(unchanged);
    expect(bases.instanceMatrix.updateRanges).toHaveLength(1);
    const range=bases.instanceMatrix.updateRanges[0];
    expect(range.start).toBe(0);
    expect(range.count).toBeGreaterThanOrEqual(3*16);
    expect(range.count).toBeLessThan(12*16);
    layer.update({x:39,z:0},5.41,true);
    expect(xs()).toEqual(Array.from({length:12},(_,i)=>28+i));
    layer.update({x:39,z:0},5.42,false);
    expect(bases.count).toBe(32);
    layer.update({x:39,z:0},5.43,true);
    expect(xs()).toEqual(Array.from({length:12},(_,i)=>28+i));
    layer.update({x:32,z:0},0,true);
    expect(xs()).toContain(27);
    layer.update({x:9900,z:0},.01,true);
    expect(bases.count).toBe(0);
    layer.update({x:0,z:0},.02,true);
    expect(xs()).toEqual([0,1,2,3,4,5,6,8,9,10,11,12]);
  }finally{layer.dispose();}
});
