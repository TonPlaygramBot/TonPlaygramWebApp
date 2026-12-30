// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {RainPuddles} from './RainPuddles';
import {StreetCovers} from '../tirana-neighbourhood/StreetCovers';
import {ROAD_LEVEL} from '../tirana-neighbourhood/sidewalkLevels';
import {puddleImpactGLSL} from './PuddleSpray';
import {registerVehicleSky} from './vehicleSky';

it('streams local standing water, ripples and airborne beads from a single batch and time source',()=>{
  const group=new T.Group(),owner=new T.Group(),viewer={x:0,z:0};
  const grates=new StreetCovers(group);
  const water=new RainPuddles(true);
  const pool=water['mesh'],spray=water['spray']!.mesh;
  const disposed=vi.spyOn(spray.geometry,'dispose');
  const sites=Array.from({length:24},(_,i)=>({x:(i-12)*3,z:0,yaw:.1*i}));
  grates.add(owner,sites);
  grates.update(viewer,false);
  water.drainage=(clock,rain)=>grates.updateDrainage(clock,rain);
  water.update(0,viewer,1,1);
  expect(water['drainSites']).toHaveLength(0);
  water.update(32,viewer,1,1);
  expect(water['drainSites'].length).toBeGreaterThan(0);
  expect(pool.count).toBeLessThanOrEqual(180);
  expect(spray.geometry.instanceCount).toBeLessThanOrEqual(48);
  expect(spray.geometry.getAttribute('poolTransform')).toBe(pool.instanceMatrix);
  expect(spray.geometry.getAttribute('sprayFill')).toBe(pool.geometry.getAttribute('localFill'));
  const i=water['selected'].findIndex(p=>'amount' in p);
  const matrix=new T.Matrix4();
  pool.getMatrixAt(i,matrix);
  expect(matrix.elements[13]).toBeCloseTo(ROAD_LEVEL+.014);
  const high=pool.geometry.getAttribute('localFill').getX(i);
  water.update(33,viewer,1,0,true);
  expect(water.group.visible).toBe(true);
  expect(spray.visible).toBe(false);
  expect(water['selected'].every(p=>'amount' in p)).toBe(true);
  expect(pool.count).toBeLessThanOrEqual(60);
  expect(spray.geometry.instanceCount).toBeLessThanOrEqual(16);
  water.update(45,viewer,.6,0,true);
  expect(pool.geometry.getAttribute('localFill').getX(0)).toBeLessThan(high);
  grates.remove(owner);
  water.update(45.01,viewer,.6,0,true);
  expect(water.group.visible).toBe(false);
  expect(pool.count).toBe(0);
  expect(spray.geometry.instanceCount).toBe(0);
  water.dispose();grates.dispose();
  expect(disposed).toHaveBeenCalledTimes(1);
  expect(water.group.children).toHaveLength(0);
});

it('uses the same projected surface and impact phase when the sky atlas is present or lost',()=>{
  const water=new RainPuddles(true);
  const renderer={capabilities:{maxTextures:16}} as T.WebGLRenderer;
  const unregister=registerVehicleSky(renderer,{skyRadiance:{value:null},skyMix:{value:new T.Vector4()},skyWeight:{value:0},horizon:{value:new T.Color()}});
  const pool=water['mesh'],spray=water['spray']!.mesh;
  for(const available of [true,false]){
    const s={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    pool.material.onBeforeCompile(s,renderer);
    expect(s.fragmentShader.includes('skyRelief(worldRay,citySun)')).toBe(available);
    expect(s.fragmentShader).toContain('reflectPuddleFrontage(worldPosition,worldRay,reflected)');
    expect(s.fragmentShader).toContain(puddleImpactGLSL);
    expect(spray.material.vertexShader).toContain(puddleImpactGLSL);
    expect(s.uniforms.puddleRain).toBe(spray.material.uniforms.puddleRain);
    expect(s.uniforms.puddleTime).toBe(spray.material.uniforms.puddleTime);
    unregister();
  }
  water.dispose();
});
