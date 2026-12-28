import {describe,expect,it} from 'vitest';
import * as T from 'three';
import {RoadExposure} from '../tirana-environment/RoadExposure';
import {applyRaceAsphalt} from './RaceSurface';
import {attachRaceRainRoad} from './RaceRainRoad';
import type {Track} from './simulation.mjs';

describe('asphalt exposure in the two city cameras',()=>{
  for(const hz of [30,60,120])it('uses metres per second and CSS pixels at '+hz+' Hz',()=>{
    const road=new RoadExposure(), v=road.flow.value;
    for (const ratio of [.65,1,1.75]) {
      for(let i=0;i<=hz;i++)road.sample(8+28*i/hz,Math.PI*i/hz,ratio,true);
      expect(v.z/ratio).toBeCloseTo(6);
      expect(v.y).toBeCloseTo(-1);
      road.sample(-22,Math.PI/2,ratio,true);
      expect(v.x).toBeCloseTo(1);
      expect(v.z/ratio).toBeCloseTo(3);
      road.sample(8,0,ratio,true);
      expect(v.length()).toBe(0);
    }
  });
  it('drops the current exposure on pause, reset, reduced motion or leaving a car',()=>{
    const road=new RoadExposure(), v=road.flow.value;
    road.sample(53,1,1,true);
    expect(v.z).toBe(6);
    road.sample(53,1,1,false);
    expect(v.length()).toBe(0);
    road.sample(18,-Math.PI/2,1,true);
    expect(v.x).toBeCloseTo(-1);
    expect(v.z).toBeLessThan(2);
    road.reset();
    expect(v.length()).toBe(0);
    road.sample(NaN,0,1,true);
    expect(v.length()).toBe(0);
  });
  it('projects only the scan before markings and final puddle roughness, including on a shader rebuild',()=>{
    const road=new RoadExposure();
    const material=new T.MeshStandardMaterial();
    attachRaceRainRoad(material);
    applyRaceAsphalt({surface:'asphalt'} as Track, material, road);
    for(let i=0;i<2;i++) {
      const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
      material.onBeforeCompile(shader,{} as T.WebGLRenderer);
      expect(shader.uniforms.tiranaRoadFlow).toBe(road.flow);
      const code=shader.fragmentShader;
      expect(code.match(/textureGrad\(map,/g)).toHaveLength(2);
      expect(code.indexOf('vec2 asphaltOffset=')).toBeGreaterThan(0);
      expect(code.indexOf('vec2 scanUV')).toBeGreaterThan(code.indexOf('vec2 asphaltOffset='));
      expect(code.indexOf('roughnessFactor=mix(max(.19')).toBeGreaterThan(code.indexOf('vec2 scanUV'));
    }
    material.dispose();
  });
});
