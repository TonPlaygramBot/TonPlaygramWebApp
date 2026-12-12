import {readFileSync} from 'node:fs';
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OutdoorCafeLayer} from './OutdoorCafeLayer';
import {cafeFabric,type CafeTerraceSite} from './outdoorCafeCore.mjs';

afterEach(()=>{vi.restoreAllMocks();});

async function originalFurniture(){
 const model=readFileSync('public/assets/tirana-streets/completion/cafe-terrace.glb');
 return new GLTFLoader().parseAsync(new Uint8Array(model).buffer,'');
}
const sites:CafeTerraceSite[]=Array.from({length:32},(_,i)=>({
 id:'node/'+i,buildingId:'host',x:i*2.5,z:0,yaw:.73,scale:.56,radius:1.05
}));
const viewer={x:0,z:0};
const get=(layer:OutdoorCafeLayer,part:string)=>layer.group.getObjectByName('Terrace · '+part) as T.InstancedMesh;
const matrix=new T.Matrix4();
const vertex=new T.Vector3();

it('keeps the GLB at distance and all close-up vertices inside the verified circular pocket',async()=>{
 const glb=await originalFurniture();
 const load=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValue(glb);
 const layer=new OutdoorCafeLayer(sites);
 layer.update({x:-300,z:0},false);
 expect(load).not.toHaveBeenCalled();
 layer.update(viewer,false);
 await Promise.resolve();
 layer.update(viewer,false);
 expect(load).toHaveBeenCalledTimes(1);
 expect(layer.group.children).toHaveLength(4);
 const near=get(layer,'close · furniture'),far=get(layer,'distant · furniture');
 expect([near.count,far.count]).toEqual([4,18]);
 expect(near.castShadow).toBe(true);
 expect(far.castShadow).toBe(false);
 const fabric=get(layer,'distant · fabric').geometry;
 const normals=fabric.attributes.normal;
 // Both halves of each distant canopy panel now have a real surface.
 expect(Array.from({length:normals.count},(_,i)=>vertex.fromBufferAttribute(normals,i).length())
  .every(length=>length>.99)).toBe(true);
 for(const level of ['close','distant']){
  let triangles=0;
  for(const part of ['furniture','fabric']){
   const mesh=get(layer,level+' · '+part);
   const geo=mesh.geometry,pos=geo.attributes.position;
   triangles+=(geo.index?.count??pos.count)/3;
   mesh.getMatrixAt(0,matrix);
   const origin=new T.Vector3().setFromMatrixPosition(matrix);
   let radius=0;
   for(let i=0;i<pos.count;i++){
    vertex.fromBufferAttribute(pos,i).applyMatrix4(matrix).sub(origin);
    radius=Math.max(radius,Math.hypot(vertex.x,vertex.z));
   }
   expect(radius).toBeLessThan(sites[0].radius);
   expect(radius).toBeGreaterThan(.9);
   if(part==='fabric'){
    const color=new T.Color();
    mesh.getColorAt(0,color);
    expect(color.getHex()).toBe(cafeFabric(sites[level==='close'?0:4].id));
   }
  }
  if(level==='close')expect(triangles).toBeLessThan(2800);
  else expect(triangles).toBe(272);
 }
 layer.update(viewer,true);
 expect([near.count,far.count]).toEqual([2,8]);
 expect(near.castShadow).toBe(false);
 layer.update({x:0,z:-200},true);
 expect(layer.group.children.every(m=>!m.visible)).toBe(true);
 const dispose=vi.spyOn(near.geometry,'dispose');
 const drop=vi.spyOn(near,'dispose');
 const material=vi.spyOn(near.material as T.Material,'dispose');
 layer.dispose();layer.dispose();
 expect(dispose).toHaveBeenCalledTimes(1);
 expect(drop).toHaveBeenCalledTimes(1);
 expect(material).toHaveBeenCalledTimes(1);
 expect(layer.group.children).toHaveLength(0);
});

it('holds one level around the transition, never draws both sets or loads a substitute when unavailable',async()=>{
 const glb=await originalFurniture();
 const load=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValueOnce(glb).mockRejectedValueOnce(Error('offline'));
 const first=new OutdoorCafeLayer(sites.slice(0,1));
 first.update(viewer,false);
 await Promise.resolve();
 for(const [z,count] of [[28,1],[31,1],[33,0],[31,0],[26,1]]){
  first.update({x:0,z},false);
  expect(get(first,'close · furniture').count).toBe(count);
  expect(get(first,'distant · furniture').count).toBe(1-count);
 }
 first.dispose();
 const missing=new OutdoorCafeLayer(sites);
 missing.update(viewer,false);
 await Promise.resolve();await Promise.resolve();
 missing.update(viewer,false);
 expect(load).toHaveBeenCalledTimes(2);
 expect(missing.group.userData.assetUnavailable).toBe(true);
 expect(missing.group.children).toHaveLength(0);
 missing.dispose();
});

it('disposes a late GLB and never remounts a retired terrace',async()=>{
 const glb=await originalFurniture();
 const source=glb.scene.getObjectByProperty('isMesh',true) as T.Mesh;
 const drop=vi.spyOn(source.geometry,'dispose');
 vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValueOnce(glb);
 const layer=new OutdoorCafeLayer(sites);
 layer.update(viewer,false);
 layer.dispose();
 await Promise.resolve();
 layer.update(viewer,false);
 expect(drop).toHaveBeenCalledTimes(1);
 expect(layer.group.children).toHaveLength(0);
});
