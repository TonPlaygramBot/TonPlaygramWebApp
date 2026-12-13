// @vitest-environment node
import {expect,test} from 'vitest';
import * as T from 'three';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {HERO_IDS} from '../tirana-neighbourhood/assets.mjs';
import {AGED_HOUSING_IDS} from '../tirana-city-source/housingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../tirana-city-source/neighbourhoodProfiles.mjs';
import {COMPLETED_BUILDING_IDS} from './buildingRegistry.mjs';
import {facadeModules} from './facadeCore.mjs';
import {roomCode,roomGlass} from './homeWindows';
import {apartmentMounts,type Fitting} from './apartmentMounts';
import {ApartmentTrim} from './ApartmentTrim';

const house=NEIGHBOURHOOD.buildings.find(b=>b.id==='945596209');
const bays=facadeModules(house,{allowEstimatedHeight:true});
const mounts=apartmentMounts(house,bays);
const styles:Fitting[]=['iron','screen','guard','shutters'];

test('physical details stay on tagged flats with existing free mounts',()=>{
  expect(new Set(mounts.map(p=>p.fitting))).toEqual(new Set(styles));
  expect(apartmentMounts(house,bays)).toEqual(mounts);
  const paired=new Set();
  for(const {bay,fitting} of mounts){
    const i=bays.indexOf(bay);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(paired.has(bay)).toBe(false);paired.add(bay);
    if(fitting==='iron'||fitting==='screen'){
      expect(bay.model).toBe('balcony_bay');
      const previous=bays[i-1];
      expect(previous.flat?.sill).toBe(false);
      expect([bay.x,bay.y,bay.z,bay.yaw]).toEqual([previous.x,previous.y,previous.z,previous.yaw]);
    }else{
      expect(bay.flat?.sill).toBe(true);
      expect(roomCode(bay)%4).not.toBe(1);
      expect(bays[i+1]?.model).not.toBe('air_conditioner');
    }
  }
  for(const override of [{part:true},{name:'Landmark'}, {sourceBuildingId:'other'},
    ...['shop','government','historic','office','building:colour','military'].map(k=>({tags:{...house.tags,[k]:'yes'}})),
    {tags:{...house.tags,building:'yes'}}])expect(apartmentMounts({...house,...override},bays)).toEqual([]);
  const orphan=bays.filter(q=>q.model==='balcony_bay');
  expect(apartmentMounts(house,orphan)).toEqual([]);
});

test('admitted instances inherit the actual host transform and respect both quality limits',()=>{
  const root=new T.Group(),layer=new ApartmentTrim(root);
  layer.register(house,bays);
  const matrix=new T.Matrix4();
  for(const battery of [false,true]){
    layer.reset();
    for(const [index,fitting] of styles.entries()){
      const {bay}=mounts.find(m=>m.fitting===fitting&&m.bay.y<25)!;
      const x=bay.x+Math.sin(bay.yaw)*5,z=bay.z+Math.cos(bay.yaw)*5;
      matrix.makeRotationY(bay.yaw).scale(new T.Vector3(bay.scaleX??1,bay.scaleY??1,1)).setPosition(bay.x,bay.y,bay.z);
      for(let i=0;i<60;i++)layer.include(bay,matrix,{x,z},battery);
      const mesh=root.children[index] as T.InstancedMesh;
      const actual=new T.Matrix4();mesh.getMatrixAt(0,actual);
      expect(actual.elements).toEqual(Array.from(new Float32Array(matrix.elements)));
    }
    layer.flush();
    const meshes=root.children as T.InstancedMesh[];
    expect(meshes.map(m=>m.count)).toEqual(battery?[7,7,8,7]:[26,26,28,26]);
    const count=meshes.reduce((sum,m)=>sum+m.count*m.geometry.getAttribute('position').count/3,0);
    expect(count).toBeLessThanOrEqual(battery?2600:9500);
  }
  layer.reset();
  for(const {bay} of mounts){
    layer.include(bay,matrix,{x:bay.x-Math.sin(bay.yaw)*3,z:bay.z-Math.cos(bay.yaw)*3},false);
    layer.include(bay,matrix,{x:bay.x+200,z:bay.z+200},false);
  }
  layer.flush();
  expect(root.children.every(m=>!m.visible)).toBe(true);
  let released=0;
  root.children.forEach(m=>(m as T.Mesh).geometry.addEventListener('dispose',()=>released++));
  layer.dispose();
  expect(released).toBe(4);expect(root.children).toHaveLength(0);
});

test('screen panels stay below planters, inside the handrail and on the slab',()=>{
  const root=new T.Group(),layer=new ApartmentTrim(root);
  const meshes=root.children as T.InstancedMesh[];
  for(const [i,m] of meshes.entries()){
    const normal=m.geometry.getAttribute('normal');
    for(let j=0;j<normal.count;j+=3){
      const length=Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j));
      expect(length).toBeCloseTo(1,4);
    }
    m.geometry.computeBoundingBox();
    const {min,max}=m.geometry.boundingBox!;
    if(i<2){
      expect(min.y).toBeGreaterThan(-.921);expect(max.y).toBeLessThan(.009);
      expect(min.z).toBeGreaterThan(.035);expect(max.z).toBeLessThan(.971);
      expect(Math.max(-min.x,max.x)).toBeLessThan(1.215);
      const p=m.geometry.getAttribute('position');
      for(let j=0;j<p.count;j++)if(Math.abs(p.getX(j))<1.15)expect(p.getY(j)).toBeLessThan(-.03);
    }else{
      expect(min.z).toBeGreaterThan(0);
      expect(max.z).toBeLessThan(.325);
      expect(min.y).toBeGreaterThan(-.851);
      expect(max.y).toBeLessThan(.85);
    }
  }
  layer.dispose();
});

test('the room box is confined to the existing near-kit material',()=>{
  for(const layout of ['kit','housing'] as const){
    const glass=roomGlass(new T.MeshStandardMaterial(),layout);
    const shader={...T.ShaderLib.standard};
    glass.onBeforeCompile(shader as Parameters<typeof glass.onBeforeCompile>[0],{} as T.WebGLRenderer);
    expect(shader.fragmentShader.includes('#define TIRANA_KIT_ROOM')).toBe(layout==='kit');
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance*=paneLight');
    expect(glass.userData.environmentWindow).toBe(true);
    glass.dispose();
  }
});

test('count mapped, non-overlapping physical bays and separately report existing coded glass',()=>{
  const cells=new Set<string>(),streets=new Set<string>();
  let buildings=0,rooms=0,hosts=0;
  const total={iron:0,screen:0,guard:0,shutters:0};
  for(const b of NEIGHBOURHOOD.buildings){
    if(!['apartments','residential'].includes(b.tags?.building)||HERO_IDS.has(b.id)||
      COMPLETED_BUILDING_IDS.has(b.id)||AGED_HOUSING_IDS.has(b.id)||NEIGHBOURHOOD_REFERENCE_PROFILES[b.id])continue;
    const modules=facadeModules(b,{allowEstimatedHeight:true});
    const panes=modules.filter(p=>p.flat);
    if(panes.length){rooms+=panes.length;hosts++;}
    const parts=apartmentMounts(b,modules);
    if(!parts.length)continue;
    buildings++;
    if(b.tags['addr:street'])streets.add(b.tags['addr:street']);
    const ring:number[][]=b.p;
    const x=ring.reduce((sum,p)=>sum+p[0]/ring.length,0),z=ring.reduce((sum,p)=>sum+p[1]/ring.length,0);
    cells.add(Math.floor(x/960)+':'+Math.floor(z/960));
    for(const item of parts)total[item.fitting]++;
  }
  console.log({buildings,cells:cells.size,streets:streets.size,total,rooms,hosts});
  expect(buildings).toBeGreaterThan(230);expect(cells.size).toBeGreaterThan(24);
  expect(total.iron+total.screen).toBeGreaterThan(8500);
  expect(total.guard+total.shutters).toBeGreaterThan(14000);
  expect(rooms).toBeGreaterThan(110000);
},30000);
