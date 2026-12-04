import {readFile} from 'node:fs/promises';
import {expect,test,vi} from 'vitest';
import {InstancedMesh,Matrix4} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {FacadeCompletionLayer} from './FacadeCompletionLayer';
test('the existing Blender GLB binds low-home windows and observes the mobile instance budget',async()=>{
 const bytes=await readFile(new URL('../../../public/assets/tirana-streets/completion/city-completion-kit.glb',import.meta.url));
 const spy=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(async function(this:GLTFLoader){
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length) as ArrayBuffer,'');
 });
 const buildings=Array.from({length:20},(_,i)=>{
  const x=(i%5)*14,z=Math.floor(i/5)*10;
  return {id:'fixture'+i,h:3.2,minHeight:0,tags:{building:'house'},p:[[x,z],[x+12,z],[x+12,z+7],[x,z+7]]};
 });
 const layer=new FacadeCompletionLayer(buildings);
 try{
  layer.update(0,{x:30,z:20},true);
  await vi.waitFor(()=>expect(layer.group.userData.source).toBe('Blender glTF kit'));
  layer.update(1,{x:30,z:20},true);
  const windows=layer.group.children.filter((m):m is InstancedMesh=>m instanceof InstancedMesh&&m.instanceMatrix.count===900);
  expect(windows.length).toBeGreaterThan(0);
  const m=new Matrix4();
  for(const w of windows){
   expect(w.count).toBeGreaterThan(0);expect(w.count).toBeLessThanOrEqual(320);
   w.getMatrixAt(0,m);expect(m.elements.every(Number.isFinite)).toBe(true);
  }
 }finally{layer.dispose();spy.mockRestore();}
});
