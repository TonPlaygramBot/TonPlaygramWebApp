import {describe, expect, it, vi} from 'vitest';
import {MeshStandardMaterial, PerspectiveCamera, PointLight, RGFormat, ShaderLib, type DataTexture, type Vector4} from 'three';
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

describe('Tirana 27 asphalt lighting between the local and aerial ranges',()=>{
 function streetSetup(){
  const material=new MeshStandardMaterial();
  const near=vi.fn(()=>[{x:130,z:0,yaw:0,height:7,style:'street-arm'}]);
  const layer=new AerialStreetLights(near,()=>0,material);
  const camera=new PerspectiveCamera();
  camera.position.set(0,2,0);
  const fixtures=[{x:61-1.35,z:1,yaw:0,height:7,style:'street-arm'}];
  const shader={...ShaderLib.standard,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader,{} as Parameters<typeof material.onBeforeCompile>[1]);
  const map=shader.uniforms.aerialRoadMap.value as DataTexture;
  const grid=shader.uniforms.streetGrid.value as Vector4;
  const read=(x:number,z:number)=>{
   const col=Math.floor((x-grid.x)/2),row=Math.floor((z-grid.y)/2);
   return map.image.data![(row*map.image.width+col)*2+1];
  };
  return {camera,layer,fixtures,near,material,map,grid,read};
 }
 it('keeps the pools on the lamp heads across grid shifts and profile changes without an extra query',()=>{
  const {camera,layer,fixtures,near,material,map,grid,read}=streetSetup();
  const initial=map.version;
  expect(map.format).toBe(RGFormat);
  layer.update(camera,1,false,0,1,fixtures);
  expect(map.version).toBe(initial);
  layer.update(camera,2,false,1,1,fixtures);
  expect(read(61,1)).toBe(255);
  const shoulder=read(67,1);
  expect(shoulder).toBeLessThan(255);
  expect(shoulder).toBeGreaterThan(0);
  expect(read(77,1)).toBe(0);
  expect(grid.w).toBe(175);
  const night=map.version;
  camera.position.x=15;
  layer.update(camera,3,false,.6,1,fixtures);
  expect(map.version).toBe(night);
  expect(grid.z).toBe(.6);
  camera.position.x=32.75;
  layer.update(camera,4,false,1,1,fixtures);
  expect(map.version).toBe(night+1);
  expect(read(67,1)).toBe(shoulder);
  layer.update(camera,5,true,1,1,fixtures);
  expect(grid.w).toBe(125);
  expect(read(61,1)).toBe(255);
  expect(near).not.toHaveBeenCalled();
  expect(layer.points.visible).toBe(false);
  layer.update(camera,6,true,1,1,[]);
  expect(grid.z).toBe(0);
  layer.dispose();material.dispose();
 });
 it('crossfades without clearing the other channel on takeoff and frees the shared texture once',()=>{
  const {camera,layer,fixtures,near,material,map,grid,read}=streetSetup();
  const disposed=vi.fn();map.addEventListener('dispose',disposed);
  camera.position.y=55;
  layer.update(camera,1,false,1,1,fixtures);
  expect(grid.z).toBeCloseTo(.5);
  expect(read(61,1)).toBe(255);
  expect(near).toHaveBeenCalledTimes(1);
  const aerial=()=>map.image.data!.some((value,i)=>i%2===0&&value>0);
  expect(aerial()).toBe(true);
  camera.position.y=85;
  layer.update(camera,2,false,1,1,fixtures);
  expect(grid.z).toBe(0);
  camera.position.set(45,2,0);
  layer.update(camera,3,false,1,1,fixtures);
  expect(grid.z).toBe(1);
  expect(aerial()).toBe(true);
  layer.dispose();material.dispose();
  expect(disposed).toHaveBeenCalledTimes(1);
 });
});
