// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {installStreetPlinth,streetPlinthGLSL} from './streetPlinth';
import {installFacadePhotomaterials} from './facadePhotomaterials';
import {colorCentralFacade} from './districtFacadeTint';

it('preserves roof colour and approved wall finishes when the plinth material shares a batch',()=>{
  const p=[[0,0],[16,0],[16,12],[0,12]];
  const shape=new T.Shape(p.map(([x,y])=>new T.Vector2(x,-y)));
  const geo=new T.ExtrudeGeometry(shape,{depth:10,bevelEnabled:false}).rotateX(-Math.PI/2);
  const wall=new T.MeshStandardMaterial({vertexColors:true});
  installStreetPlinth(wall);
  const key=wall.customProgramCacheKey();
  installStreetPlinth(wall);
  expect(wall.customProgramCacheKey()).toBe(key);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  wall.onBeforeCompile(shader as Parameters<typeof wall.onBeforeCompile>[0],{} as T.WebGLRenderer);
  expect(shader.fragmentShader.split(streetPlinthGLSL)).toHaveLength(2);
  expect(shader.vertexShader).toContain('abs(normal.y)<.5');
  for(const protectedWall of [false,true]){
    colorCentralFacade(geo,{id:'411',h:10,p,tags:protectedWall?{'building:colour':'red'}:{}},0xe1d2b7);
    const tint=geo.getAttribute('color'),normals=geo.getAttribute('normal');
    for(let i=0;i<tint.count;i++){
      const raw=Math.min(tint.getX(i),tint.getY(i),tint.getZ(i));
      expect(raw<.998).toBe(!protectedWall&&Math.abs(normals.getY(i))<.5);
    }
  }
  wall.dispose();geo.dispose();
});

it('the streamed wall masks the normal and roughness of plaster only on uncovered glazing',()=>{
  const m=new T.MeshStandardMaterial();
  const hook=installFacadePhotomaterials(m,undefined,false);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  m.onBeforeCompile(shader as Parameters<typeof m.onBeforeCompile>[0],{} as T.WebGLRenderer);
  expect(shader.fragmentShader).toContain(streetPlinthGLSL);
  expect(shader.fragmentShader).toContain('exposedPane *= transmission');
  expect(shader.fragmentShader).toContain('mix(roughnessFactor, .31, exposedPane)');
  expect(shader.fragmentShader).toContain('mix(normal,surfaceNormal,exposedPane)');
  hook.dispose();m.dispose();
});
