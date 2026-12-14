// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {CinematicAtmosphere} from './CinematicAtmosphere';

vi.mock('./RainPuddles',()=>({
  RainPuddles:class {
    group=new T.Group();
    update(){}
    dispose(){}
  }
}));

it('uses the daylight angle and respects a shared shadow deadline while stationary and moving',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),sun=new T.DirectionalLight();
  const renderer={shadowMap:{enabled:true}} as T.WebGLRenderer;
  scene.add(sun,sun.target);
  const sky=new CinematicAtmosphere(scene,renderer,529);
  camera.position.set(80,10,64);
  sky.setPresentation(p=>({...p,hour:12,sunHeight:1}));
  sky.update(1,camera);
  const light=sun.position.clone().sub(sun.target.position).normalize();
  expect(light.x).toBeCloseTo(0);
  expect(light.z).toBeGreaterThan(.5);
  expect(sun.target.position.distanceTo(new T.Vector3(80,8.4,64))).toBeLessThan(.1);
  sun.shadow.needsUpdate=false;
  sky.update(1.05,camera);
  expect(sun.shadow.needsUpdate).toBe(false);
  camera.position.x+=.8;
  sky.update(1.06,camera);
  expect(sun.shadow.needsUpdate).toBe(true);
  renderer.shadowMap.enabled=false;
  const held=sun.target.position.clone();
  camera.position.x+=.7;
  sky.update(1.07,camera,true);
  expect(sun.target.position.equals(held)).toBe(true);
  camera.position.z+=55;
  sky.update(1.08,camera,true);
  expect(sun.target.position.z).toBeCloseTo(camera.position.z,0);
  sky.setPresentation(p=>({...p,hour:8,sunHeight:.5}));
  sky.update(0,camera);
  expect(sun.position.x).toBeGreaterThan(sun.target.position.x+80);
  sky.dispose();
});
