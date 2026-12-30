// @vitest-environment node
import {expect, it} from 'vitest';
import * as T from 'three';
import {SurfaceImpactMarks} from './SurfaceImpactMarks';

it('grows one fracture on repeated vehicle impacts and carries its normal through turns',()=>{
  const env=new T.Scene(),car=new T.Group(),material=new T.MeshStandardMaterial({name:'windshield'});
  const glass=new T.Mesh(new T.PlaneGeometry(2,1),material);
  glass.position.set(0,1,-.22);
  env.add(car);car.add(glass);
  const marks=new SurfaceImpactMarks(), feedback:string[]=[];
  const original=material.onBeforeCompile;
  marks.bindEnvironment(env,(_p,_normal,m)=>feedback.push(m));
  const hit={kind:'hit',hitKind:'car',objectId:'cab',weapon:'test',owner:'local',id:1,at:0,
    x:0,y:1,z:0,toX:0,toZ:0,nx:0,ny:0,nz:1,incident:{x:.25,y:0,z:-1}};
  marks.update([hit],0,()=>car);
  const shader={fragmentShader:'#include <color_fragment>',vertexShader:'#include <project_vertex>',uniforms:{}};
  material.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
  const uniforms=shader.uniforms as Record<string,{value:T.Vector4[]}>;
  const cuts=uniforms.tiranaBrokenPanes.value,fronts=uniforms.tiranaCrackFronts.value;
  expect(cuts[0].x).toBeCloseTo(.055);
  expect(cuts[0].w).toBeCloseTo(.024);
  expect(fronts[0].z).toBeCloseTo(1);
  expect(marks.mesh.count).toBe(0);
  marks.update([hit,{...hit,id:2}],.1,()=>car);
  expect(cuts[0].w).toBeCloseTo(.045);
  expect(cuts[1].w).toBe(0);
  expect(feedback).toEqual(['glass','glass']);
  car.rotation.y=Math.PI/2;car.position.x=5;
  marks.update([],1,()=>car);
  expect(cuts[0].x).toBeCloseTo(4.78);
  expect(fronts[0].x).toBeCloseTo(1);
  marks.reset();
  expect(material.onBeforeCompile).toBe(original);
  expect(cuts[0].w).toBe(0);
  marks.dispose();glass.geometry.dispose();material.dispose();
});
