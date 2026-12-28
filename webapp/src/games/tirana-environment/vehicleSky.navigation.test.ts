// @vitest-environment node
import * as T from 'three';
import {expect,it} from 'vitest';
import {prepareVehicleMaterials} from '../tiranastreets-november/vehicleMaterials';
import {registerVehicleSky} from './vehicleSky';

it('uses the live scene sky for car paint and glass without cloning or modifying source maps',()=>{
  const renderer={} as T.WebGLRenderer;
  const paint=new T.MeshStandardMaterial({metalness:.4,roughness:.33,roughnessMap:new T.Texture()});
  const pane=new T.MeshStandardMaterial({name:'Windshield',transparent:true,opacity:.5});
  const matte=new T.MeshStandardMaterial({roughness:1});
  const root=new T.Mesh(new T.BoxGeometry(),[paint,pane,matte]);
  const rough=paint.roughnessMap;
  const sky={top:{value:new T.Color()},horizon:{value:new T.Color()},sunDirection:{value:new T.Vector3()},
    night:{value:0},twilight:{value:0},cloud:{value:.25}};
  const remove=registerVehicleSky(renderer,sky);
  prepareVehicleMaterials(root);
  prepareVehicleMaterials(root);
  function compile(material:T.MeshStandardMaterial,context=renderer){
    const shader={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader} as T.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader,context);
    return shader;
  }
  for(const m of [paint,pane]){
    const shader=compile(m);
    expect(shader.fragmentShader.match(/vec3 getIBLRadiance\(/g)).toHaveLength(1);
    expect(shader.fragmentShader).toContain('textureCubeUV( envMap, envMapRotation * reflectVec, roughness )');
    for(const [night,dusk,cloud] of [[0,0,.05],[.3,1,.4],[1,0,1]]){
      sky.night.value=night;sky.twilight.value=dusk;sky.cloud.value=cloud;
      expect(shader.uniforms.cityNight.value).toBe(night);
      expect(shader.uniforms.cityCloud.value).toBe(cloud);
      expect(shader.uniforms.cityDusk.value).toBe(dusk);
    }
    expect(compile(m,{} as T.WebGLRenderer).uniforms.cityNight).toBeUndefined();
  }
  expect(paint.roughnessMap).toBe(rough);
  expect(compile(matte).uniforms.cityNight).toBeUndefined();
  remove();
  expect(compile(paint).uniforms.cityNight).toBeUndefined();
  root.geometry.dispose();rough?.dispose();root.material.forEach(m=>m.dispose());
});
