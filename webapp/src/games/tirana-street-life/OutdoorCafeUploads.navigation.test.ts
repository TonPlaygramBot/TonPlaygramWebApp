// @vitest-environment node
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OutdoorCafeLayer} from './OutdoorCafeLayer';
import {districtTerraces,courtyardTerraces} from './districtTerraces.mjs';

it('preserves actual terrace bounds and buffers through movement, quality and hidden transitions without stationary reuploads',async()=>{
 const asset=readFileSync('public/assets/tirana-streets/completion/cafe-terrace.glb');
 const glb=await new GLTFLoader().parseAsync(new Uint8Array(asset).buffer,'');
 const load=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValue(glb);
 // Current baked source rows; session track/clearance filtering is owned by StreetLifeLayer.
 const district=districtTerraces(undefined);
 const sites=[...district,...courtyardTerraces(undefined,district)];
 const viewer={x:452.75412855103167,z:-277.3593516166389};
 const layer=new OutdoorCafeLayer(sites);
 const meshes=()=>layer.group.children.filter((node):node is T.InstancedMesh=>node instanceof T.InstancedMesh);
 const fields=(m:T.InstancedMesh)=>[m.instanceMatrix,...(m.instanceColor?[m.instanceColor]:[])];
 const versions=()=>meshes().flatMap(m=>fields(m).map(a=>a.version));
 const ranges=()=>meshes().flatMap(m=>fields(m).map(a=>a.updateRanges.map(r=>({...r}))));
 const clear=()=>meshes().forEach(m=>fields(m).forEach(a=>a.clearUpdateRanges()));
 function verifyBounds(){
  for(const mesh of meshes().filter(m=>m.visible)){
   const before=mesh.boundingSphere!.clone();
   // Independently recompute Three's exact bounds, bypassing the spy.
   T.InstancedMesh.prototype.computeBoundingSphere.call(mesh);
   expect(mesh.boundingSphere).toEqual(before);
  }
 }
 try{
  layer.update(viewer,false);await Promise.resolve();layer.update(viewer,false);
  expect(load).toHaveBeenCalledTimes(1);
  expect(layer.group.getObjectByName('Terrace · distant · furniture')).toBeTruthy();
  expect(meshes().filter(m=>m.visible)).toHaveLength(9);
  expect(meshes().reduce((sum,m)=>sum+m.count,0)).toBe(39);
  verifyBounds();
  const spies=meshes().map(mesh=>vi.spyOn(mesh,'computeBoundingSphere'));
  const initial=versions(),pending=ranges();
  layer.update(viewer,false);
  expect(versions()).toEqual(initial);expect(ranges()).toEqual(pending);
  clear();
  for(let i=0;i<12;i++)layer.update(viewer,false);
  expect(versions()).toEqual(initial);
  expect(ranges().every(r=>r.length===0)).toBe(true);
  expect(spies.every(spy=>spy.mock.calls.length===0)).toBe(true);
  for(const [dx,dz,battery] of [[2,0,false],[15,0,false],[30,15,false],[0,0,true],[40,20,true],[400,400,true],[0,0,false]] as const){
   layer.update({x:viewer.x+dx,z:viewer.z+dz},battery);
   verifyBounds();
   if(dx===400)expect(meshes().every(m=>!m.visible)).toBe(true);
   if(battery)expect(meshes().every(m=>!m.castShadow)).toBe(true);
  }
  expect(meshes().reduce((sum,m)=>sum+m.count,0)).toBe(39);
  const before=ranges(),version=versions();
  layer.update(viewer,false);
  expect(ranges()).toEqual(before);expect(versions()).toEqual(version);
 }finally{layer.dispose();vi.restoreAllMocks();}
});
