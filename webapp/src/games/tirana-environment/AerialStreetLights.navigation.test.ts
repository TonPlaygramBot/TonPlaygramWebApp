import {describe, expect, it, vi} from 'vitest';
import {PerspectiveCamera, PointLight} from 'three';
import {AerialStreetLights} from './AerialStreetLights';

function setup(){
 const lamps=Array.from({length:1800},(_,i)=>({x:80+i/10,z:40,yaw:0,height:6.4,style:'street-arm'}));
 const near=vi.fn((_viewer:{x:number;z:number},_radius:number,_limit:number)=>lamps);
 const layer=new AerialStreetLights(near,()=>10);
 const camera=new PerspectiveCamera();
 const move=(x:number,y:number,z:number)=>{
   camera.position.set(x,y,z);
   camera.lookAt(x+345,0,z);
   camera.updateMatrixWorld();
 };
 return {near,layer,camera,move};
}
describe('Tirana 27 distant aerial street lamps',()=>{
 it('never submits the extra draw in daylight or at street level',()=>{
  const {near,layer,camera,move}=setup();
  move(0,18,0);
  layer.update(camera,5,false,1,1);
  expect(near).not.toHaveBeenCalled();
  expect(layer.points.visible).toBe(false);
  move(0,300,0);
  layer.update(camera,10,false,0,1);
  expect(near).not.toHaveBeenCalled();
  expect(layer.points.visible).toBe(false);
  layer.dispose();
 });
 it('selects actual lamp heads ahead of an aerial camera in one depth-tested points batch',()=>{
  const {near,layer,camera,move}=setup();
  move(0,300,0);
  layer.update(camera,20,false,1,1);
  const [anchor,span,max]=near.mock.calls[0];
  expect(anchor.x).toBeGreaterThan(120);
  expect(span).toBe(1100);
  expect(max).toBe(1100);
  expect(layer.geometry.drawRange.count).toBe(1100);
  expect(layer.positions.getX(0)).toBeCloseTo(81.35);
  expect(layer.positions.getY(0)).toBeCloseTo(16.455);
  expect(layer.points.visible).toBe(true);
  expect(layer.points).not.toBeInstanceOf(PointLight);
  expect(layer.material.depthTest).toBe(true);
  expect(layer.material.depthWrite).toBe(false);
  layer.dispose();
 });
 it('centers the lamp search on the viewed ground at high altitude without increasing the battery query',()=>{
  const {near,layer,camera}=setup();
  camera.position.set(0,650,0);
  camera.lookAt(700,10,0);
  camera.updateMatrixWorld();
  layer.update(camera,20,true,1,1);
  const [anchor,radius,max]=near.mock.calls[0];
  expect(anchor.x).toBeCloseTo(700);
  expect(radius).toBe(750);
  expect(max).toBe(540);
  expect(layer.geometry.drawRange.count).toBe(540);
  expect(layer.material.uniforms.reach.value).toBe(1390);
  layer.dispose();
 });
 it('bounds the mobile profile, does not restream when stationary, and fades out on descent',()=>{
  const {near,layer,camera,move}=setup();
  move(0,64,0);
  layer.update(camera,20,true,1,.55);
  expect(layer.geometry.drawRange.count).toBe(540);
  const partial=layer.material.uniforms.strength.value;
  expect(partial).toBeGreaterThan(0);
  expect(partial).toBeLessThan(.88);
  layer.update(camera,21,true,1,1);
  expect(near).toHaveBeenCalledTimes(1);
  move(200,100,0);
  layer.update(camera,22,true,1,1);
  expect(near).toHaveBeenCalledTimes(2);
  expect(layer.geometry.drawRange.count).toBe(540);
  move(200,30,0);
  layer.update(camera,23,true,1,1);
  expect(layer.points.visible).toBe(false);
  layer.dispose();
 });
});
