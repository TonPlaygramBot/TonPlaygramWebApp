import {describe,expect,it} from 'vitest';
import * as T from 'three';
import {linkStreetSky} from '../tirana-neighbourhood/streetSky';
import {LanaBanks,LANA_TREES,seatBankTrees} from './LanaBanks';
import {LANA_PLANTS,LANA_VERGE,LANA_TRUNK_LEVELS} from './lanaBankData.mjs';

const [,x,z]=LANA_VERGE.find(([kind])=>kind==='lamp')!;
describe('Lana promenade and river planting',()=>{
 it('uses a bounded local pool, updates glass with the same night value and retires cleanly',()=>{
  const layer=new LanaBanks();
  layer.update(0,{x:9000,z:9000});
  expect(layer.group.children).toHaveLength(0);
  layer.update(1,{x,z});
  const meshes=layer.group.children as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  expect(meshes.length).toBe(5);
  expect(meshes.every(m=>m.count<=m.instanceMatrix.count)).toBe(true);
  const glass=meshes.find(m=>m.name.endsWith('opal glass'))!;
  expect(glass.count).toBeGreaterThan(0);
  expect(glass.material.emissiveIntensity).toBe(0);
  layer.update(1.05,{x,z},false,1);
  expect(glass.material.emissiveIntensity).toBeCloseTo(3.6);
  const [u,v]=LANA_PLANTS[23];
  layer.update(2,{x:u,z:v},true);
  expect(meshes[3].count+meshes[4].count).toBeGreaterThan(0);
  expect(meshes[3].count+meshes[4].count).toBeLessThanOrEqual(46);
  expect(meshes[2]).toBe(glass);
  let freed=0;
  for(const m of meshes)m.geometry.addEventListener('dispose',()=>freed++);
  layer.update(3,{x:9000,z:9000});
  expect(layer.group.visible).toBe(false);
  layer.dispose();layer.dispose();layer.update(4,{x,z});
  expect(freed).toBe(5);
  expect(layer.group.children.length).toBe(0);
 });
 it('moves the fade band without reallocating the batches or changing the planted roots',()=>{
  const bank=new LanaBanks();
  const [x,z]=LANA_PLANTS[23];
  bank.update(1,{x,z});
  const plants=bank.group.children.slice(3) as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader} as T.WebGLProgramParametersWithUniforms;
  plants[0].material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  const band=shader.uniforms.lanaVergeBand;
  expect(band.value.toArray()).toEqual([76,112]);
  expect(shader.vertexShader).toContain('modelMatrix*instanceMatrix[3]');
  const roots=plants.map(m=>m.instanceMatrix.array.slice(0,m.count*16));
  bank.update(2,{x,z},true);
  expect(band.value.toArray()).toEqual([32,49]);
  expect(plants[0].count).toBeLessThanOrEqual(31);
  expect(plants[1].count).toBeLessThanOrEqual(15);
  plants.forEach((m,i)=>expect(m.instanceMatrix.array.slice(0,m.count*16)).toEqual(roots[i].slice(0,m.count*16)));
  bank.update(3,{x,z});
  expect(band.value.toArray()).toEqual([76,112]);
  bank.dispose();
 });
 it('shares the Career sun and weather while leaving other scenes on the original shader',()=>{
  const sunDirection={value:new T.Vector3(1,.5,0)},weather={value:new T.Vector2()};
  linkStreetSky(weather,{sunDirection});
  for(const active of [true,false]){
    const bank=new LanaBanks(undefined,active?weather:undefined);
    bank.update(1,{x,z});
    const leaves=bank.group.children[3] as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader} as T.WebGLProgramParametersWithUniforms;
    leaves.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
    expect(shader.uniforms.paneSun).toBe(active?sunDirection:undefined);
    expect(shader.uniforms.lanaWeather).toBe(active?weather:undefined);
    expect(shader.vertexShader.includes('tip*through*daylight')).toBe(active);
    bank.dispose();
  }
 });
 it('seats mapped trunks on the slope without moving a source point into concrete',()=>{
  const sample=LANA_TREES[0];
  const id='node/4642389784';
  const drop=LANA_TRUNK_LEVELS.find(([,level])=>level===null)![0];
  const applied=seatBankTrees([sample,{...sample,id},{...sample,id:drop}]);
  expect(applied).toHaveLength(2);
  expect(applied[0]).toBe(sample);
  expect(applied[1]).toMatchObject({id,x:sample.x,z:sample.z});
  expect(applied[1].baseOffset).toBeCloseTo(-.264);
 });
 it('excludes the race ribbon and keeps canopy sites stable',()=>{
  const layer=new LanaBanks(()=>true);
  layer.update(1,{x,z});
  expect(layer.group.visible).toBe(false);
  expect(layer.group.children.length).toBe(0);
  expect(new Set(LANA_TREES.map(t=>t.id)).size).toBe(LANA_VERGE.filter(([kind])=>kind==='tree').length);
  layer.dispose();
 });
});
