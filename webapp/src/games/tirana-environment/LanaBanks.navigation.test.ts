import {StaticCityView} from '../tiranastreets-november/street-career/StaticCityView';
import {cityAltitude} from '../tirana-east/cityTerrain.mjs';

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
 it('folds and shades Career foliage within the same placement, triangle and culling budgets',()=>{
  const weather={value:new T.Vector2()};
  linkStreetSky(weather,{sunDirection:{value:new T.Vector3(0,1,0)}});
  const base=new LanaBanks(),career=new LanaBanks(undefined,weather);
  const bytes=(g:T.BufferGeometry)=>Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,g.index?.array.byteLength??0);
  const plants=(layer:LanaBanks)=>layer.group.children.slice(3) as T.InstancedMesh[];
  for(const [time,id] of [1610,1786,1335,3444].entries()){
    const [x,z]=LANA_PLANTS[id];
    for(const layer of [base,career])layer.update(time,{x,z},time%2===1);
    expect(plants(career)).toHaveLength(2);
    plants(career).forEach((m,i)=>{
      const ref=plants(base)[i];
      expect(m.count).toBeGreaterThan(0);
      expect(m.count).toBe(ref.count);
      expect(m.instanceMatrix.array.every((v,k)=>v===ref.instanceMatrix.array[k])).toBe(true);
      if(time!==0)return;
      const g=m.geometry,original=ref.geometry;
      expect(original.index).toBeNull();
      expect(g.index?.count).toBe(original.attributes.position.count);
      expect(bytes(g)).toBeLessThan(bytes(original)*.7);
      const {position,normal,color}=g.attributes;
      expect(color.normalized).toBe(true);
      const v=new T.Vector3();
      let minNormal=1,maxExtent=0;
      for(let k=0;k<position.count;k++){
        minNormal=Math.min(minNormal,v.fromBufferAttribute(normal,k).length());
        v.fromBufferAttribute(position,k);
        maxExtent=Math.max(maxExtent,Math.hypot(v.x*1.13,v.y*1.094,v.z));
      }
      expect(minNormal).toBeGreaterThan(.99);
      expect(maxExtent).toBeLessThan(2.6);
    });
  }
  base.dispose();career.dispose();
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

describe('Career riverbank visibility',()=>{
 it('retains visible blades on slopes, pans and lens changes without touching shadow casters',()=>{
  const base=new LanaBanks(),career=new LanaBanks();
  const view=new StaticCityView();
  view.banks=career.usePlantView();
  const camera=new T.PerspectiveCamera(62,390/844,.1,360);
  const root=new T.Vector3(),vertex=new T.Vector3(),matrix=new T.Matrix4();
  const batches=(layer:LanaBanks)=>layer.group.children as T.InstancedMesh[];
  const coords=(mesh:T.InstancedMesh,i:number)=>{
    mesh.getMatrixAt(i,matrix);
    root.setFromMatrixPosition(matrix);
    return root.x+','+root.z;
  };
  let tested=0,excluded=0,visible=0,expected=0,submitted=0;
  for(const site of [23,1067,2390,3877]){
    const [x,z]=LANA_PLANTS[site];
    camera.position.set(x,2,z);
    // Toggle quality without a camera change or a clock advance.
    for(const battery of [false,true]){
      for(const layer of [base,career])layer.update(0,{x,z},battery);
      for(const angle of [0,Math.PI,Math.PI/2,-Math.PI/2,0]){
        camera.rotation.y=angle;
        camera.fov=angle===Math.PI?90:62;
        camera.updateProjectionMatrix();
        const eye=view.select(camera,false);
        const before=batches(base),after=batches(career);
        for(let j=0;j<3;j++){
          expect(after[j].count).toBe(before[j].count);
          expect(after[j].instanceMatrix.array).toEqual(before[j].instanceMatrix.array);
        }
        for(let j=3;j<5;j++){
          const all=before[j],kept=after[j],keys=new Set<string>();
          for(let i=0;i<kept.count;i++)keys.add(coords(kept,i));
          const positions=all.geometry.getAttribute('position');
          expected+=all.count*positions.count/3;
          submitted+=kept.count*positions.count/3;
          tested+=all.count;
          excluded+=all.count-kept.count;
          for(let i=0;i<all.count;i++){
            const key=coords(all,i);
            const distance=Math.hypot(root.x-x,root.z-z);
            const fade=1-T.MathUtils.smoothstep(distance,battery?32:76,battery?49:112);
            if(fade===0)continue;
            // Reproduce the shader's root-relative fade and DEM lift, without
            // relying on the implementation's patch sphere or its altitude.
            for(let k=0;k<positions.count;k++){
              vertex.fromBufferAttribute(positions,k).multiplyScalar(fade).applyMatrix4(matrix);
              vertex.y+=cityAltitude(vertex.x,vertex.z);
              if(!eye.containsPoint(vertex))continue;
              expect(keys.has(key)).toBe(true);
              visible++;
              break;
            }
          }
        }
        const versions=after.map(m=>m.instanceMatrix.version);
        view.restore();
        view.select(camera,false);
        expect(after.map(m=>m.instanceMatrix.version)).toEqual(versions);
      }
    }
  }
  expect(visible).toBeGreaterThan(0);
  expect(excluded).toBeGreaterThan(tested/2);
  expect(submitted).toBeLessThan(expected/2);
  base.dispose();career.dispose();
  expect(()=>view.select(camera)).not.toThrow();
 });
});
