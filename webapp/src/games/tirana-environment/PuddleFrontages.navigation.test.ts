// @vitest-environment node
import { expect,it } from 'vitest';
import * as T from 'three';
import { PuddleFrontages } from './PuddleFrontages';
import { RainPuddles } from './RainPuddles';
import { WORLD } from '../tiranastreets/shared/world.mjs';
import { streetBuildingGrid } from '../tirana-city-source/footprintIndex.mjs';

const facade=(x:number,h=15)=>({p:[[x,-4],[x,5],[x+3,5],[x+3,-4]],h});
const pool={x:74,z:0},viewer={x:70,z:0};
const read=(a:T.BufferAttribute|T.InterleavedBufferAttribute,i=0)=>[a.getX(i),a.getY(i),a.getZ(i),a.getW(i)];

it('shares one immutable clearance grid and performs no initial or distant map scan',()=>{
 let reads=0;
 const shells=[{get p(){reads++;return facade(97).p;},h:8}];
 const g=new T.BufferGeometry(),layer=new PuddleFrontages(g,1,shells);
 try{
  layer.update(viewer,[],false);
  layer.update(viewer,[{x:150,z:0}],false);
  expect(reads).toBe(0);
  const lookup=streetBuildingGrid(shells);
  expect(reads).toBeGreaterThan(0);
  expect(streetBuildingGrid(shells)).toBe(lookup);
  expect(streetBuildingGrid(shells.slice())).not.toBe(lookup);
  layer.update(viewer,[pool],true);
  expect(read(g.getAttribute('poolWall'))).toEqual([97,-4,0,1]);
  expect(read(g.getAttribute('poolRise'))).toEqual([9,0,8,28]);
 }finally{g.dispose();}
});

it('reflects the first facing segment across cell boundaries, skipping elevated and rear shells',()=>{
 const behind=facade(59,22),front=facade(92,10);
 const g=new T.BufferGeometry(),layer=new PuddleFrontages(g,180,[
  facade(112),behind,{...facade(77),minHeight:3},{...facade(85),special:'landmark'},front
 ]);
 const wall=g.getAttribute('poolWall'),rise=g.getAttribute('poolRise');
 try{
  const many=Array.from({length:18},()=>pool);
  layer.update(viewer,many,false);
  expect(read(wall)).toEqual([92,-4,0,1]);
  expect(read(rise,11)).toEqual([9,0,10,46]);
  expect(read(rise,12)).toEqual([0,0,0,0]);
  layer.update({x:78,z:0},many,true);
  expect(read(wall,4)).toEqual([62,5,0,-1]);
  expect(read(rise,4)).toEqual([9,0,22,28]);
  expect(read(rise,5)).toEqual([0,0,0,0]);
  layer.update({x:74,z:6},[pool],true);
  expect(read(wall)).toEqual([0,0,0,0]);
  expect(read(rise)).toEqual([0,0,0,0]);
 }finally{g.dispose();}
});

it('uses the inner wall of an open courtyard and never reflects a wall from inside a solid',()=>{
 const g=new T.BufferGeometry(),layer=new PuddleFrontages(g,3,[
  {h:12,p:[[60,-10],[60,10],[93,10],[93,-10]],holes:[[[70,-5],[70,5],[79,5],[79,-5]]]}
 ]);
 try{
  layer.update(viewer,[pool,{x:81,z:0}],false);
  expect(read(g.getAttribute('poolWall'))).toEqual([79,5,0,-1]);
  expect(read(g.getAttribute('poolRise'),1)).toEqual([0,0,0,0]);
 }finally{g.dispose();}
});

it('keeps the original non-Career batch and reflects mapped walls on Career roads',()=>{
 const normal=new RainPuddles(),career=new RainPuddles(true);
 const water=(p:RainPuddles)=>p.group.children[0] as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
 try{
  expect(water(normal).geometry.hasAttribute('poolRise')).toBe(false);
  const instance=water(career),wall=instance.geometry.getAttribute('poolWall');
  const rise=instance.geometry.getAttribute('poolRise');
  const streets=WORLD.roads.filter(r=>!r.walk&&!r.bridge&&r.w>7&&r.name?.includes('Kombit'));
  let found=false;
  for(const road of streets){
   const eye={x:(road.a[0]+road.b[0])/2,z:(road.a[1]+road.b[1])/2};
   career.update(1,eye,1,1,false);
   for(let i=0;i<instance.count;i++){
    if(rise.getX(i)<=0)continue;
    found=true;
    const x=wall.getX(i),z=wall.getY(i);
    expect(streetBuildingGrid(WORLD.buildings)(x,z).some(b=>
     Math.abs(b.h-(rise.getZ(i)-rise.getY(i)))<.001 &&
     [b.p,...b.holes??[]].some(r=>r.some(p=>Math.hypot(x-p[0],z-p[1])<.001)))).toBe(true);
   }
   if(found)break;
  }
  expect(found).toBe(true);
  const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
  instance.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  expect(shader.vertexShader).toContain('vPoolWall=poolWall;');
  expect(shader.fragmentShader).toContain('reflectPuddleFrontage(worldPosition,worldRay,reflected)');
 }finally{normal.dispose();career.dispose();}
});
