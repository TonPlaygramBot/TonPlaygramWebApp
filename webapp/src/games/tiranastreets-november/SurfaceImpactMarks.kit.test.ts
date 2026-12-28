import {expect,it} from 'vitest';
import * as T from 'three';
import {SurfaceImpactMarks} from './SurfaceImpactMarks';
import {StreetKiosks} from '../tirana-city-source/StreetKioskPilotLayer';
import {BOOTH_PINS} from '../tirana-city-source/streetKioskPilotPlacement.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';

const contact={kind:'hit',hitKind:'wall',objectId:'wall',weapon:'chalk',owner:'local',id:1,at:0,
  x:0,y:1,z:0,toX:0,toZ:0,nx:0,ny:0,nz:1,incident:{x:0,y:0,z:-1}};
function setup(){
  const scene=new T.Scene(),marks=new SurfaceImpactMarks(),hits:string[]=[];
  scene.add(marks.mesh);
  marks.bindEnvironment(scene,(_point,_normal,surface)=>hits.push(surface));
  return {scene,marks,hits};
}

it('projects on an actual rotated street kiosk pane, chips it once and restores the shared shader',()=>{
  const {scene,marks,hits}=setup(),site=BOOTH_PINS[0],{id,x,z,yaw}=site;
  const kiosks=new StreetKiosks([{id,point:[x,z],tags:{shop:'kiosk'}}]);
  kiosks.update(site);scene.add(kiosks.group);
  const pane=kiosks.group.getObjectByName('glass') as T.InstancedMesh;
  const material=pane.material as T.Material,compile=material.onBeforeCompile;
  const nx=Math.sin(yaw),nz=Math.cos(yaw);
  const hit={...contact,objectId:'kiosk:'+id,x:x+.54*nx,y:groundHeight(x,z)+1.575,z:z+.54*nz,
    nx,nz,incident:{x:-nx,y:0,z:-nz}};
  marks.update([hit],0,()=>undefined);
  marks.update([hit],.2,()=>undefined);
  expect(hits).toEqual(['glass']);
  expect(material.onBeforeCompile).not.toBe(compile);
  const matrix=new T.Matrix4();
  marks.mesh.getMatrixAt(0,matrix);
  expect(new T.Vector3(0,0,1).transformDirection(matrix).dot(new T.Vector3(nx,0,nz))).toBeCloseTo(1);
  marks.reset();
  expect(material.onBeforeCompile).toBe(compile);
  marks.dispose();kiosks.dispose();
});

it('keeps a wall intact and never chips glazing behind its first contact',()=>{
  const {scene,marks,hits}=setup();
  const glass=new T.MeshBasicMaterial({name:'glass'}),window=new T.Mesh(new T.PlaneGeometry(2,2),glass);
  window.position.set(0,1,-.03);scene.add(window);
  const before=glass.onBeforeCompile;
  marks.update([contact],0,()=>undefined);
  expect(hits).toEqual(['wall']);
  expect(glass.onBeforeCompile).toBe(before);
  marks.dispose();window.geometry.dispose();glass.dispose();
});

it('uses the closest car panel, follows moving glass and expires the local aperture',()=>{
  const {scene,marks,hits}=setup();
  const root=new T.Group(),glass=new T.MeshBasicMaterial({name:'windshield'});
  const window=new T.Mesh(new T.PlaneGeometry(2,2),glass);
  window.position.set(0,1,-.1);root.add(window);scene.add(root);
  const before=glass.onBeforeCompile;
  marks.update([{...contact,objectId:'car',hitKind:'car',weapon:'ink'}],0,()=>root);
  expect(hits).toEqual(['glass']);
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <color_fragment>'};
  glass.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
  const cuts=(shader.uniforms as {tiranaBrokenPanes:{value:T.Vector4[]}}).tiranaBrokenPanes.value;
  expect(cuts[0].w).toBeGreaterThan(0);
  expect(cuts[1].w).toBe(0);
  root.position.x=3;
  marks.update([],2,()=>root);
  expect(cuts[0].x).toBeCloseTo(3);
  marks.update([],91,()=>root);
  expect(glass.onBeforeCompile).toBe(before);
  expect(cuts[0].w).toBe(0);
  marks.dispose();window.geometry.dispose();glass.dispose();
});
