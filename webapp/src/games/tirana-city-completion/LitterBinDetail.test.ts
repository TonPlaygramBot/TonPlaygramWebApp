// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {expect,test,vi} from 'vitest';
import {Box3,InstancedMesh,Matrix4,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {LitterBinDetail,LITTER_BIN_URL} from './LitterBinDetail';

test('real GLB takes over only nearby mapped bins and stays within the draw budget',async()=>{
 vi.stubGlobal('self',globalThis);vi.stubGlobal('createImageBitmap',async()=>({width:256,height:256,close(){}}));
 const bytes=await readFile(new URL('../../../public'+LITTER_BIN_URL,import.meta.url));
 const mock=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(async function(this:GLTFLoader){
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length) as ArrayBuffer,'');
 });
 const layer=new LitterBinDetail(),view={x:0,z:0};
 const points=[...Array.from({length:26},(_,i)=>({x:i+2,z:0,y:5})),{x:60,z:0,y:5}];
 try{
  expect(layer.update(points,view,true).size).toBe(0);expect(mock).not.toHaveBeenCalled();
  expect(layer.update(points,view,false).size).toBe(0);
  const {scene}=await mock.mock.results[0].value;
  const box=new Box3().setFromObject(scene),size=box.getSize(new Vector3());
  expect(size.y).toBeCloseTo(1.09,2);expect(Math.abs(box.min.y)).toBeLessThan(.005);
  const close=layer.update(points,view,false);
  expect(close.size).toBe(24);expect(close.has(points.at(-1)!)).toBe(false);
  const batches=layer.group.children as InstancedMesh[];
  expect(batches.length).toBe(3);expect(batches.every(b=>b.count===24)).toBe(true);
  const raised=new Map([[points[0],.23]]);
  layer.update(points,view,false,raised);
  const matrix=new Matrix4();
  const low=Math.min(...batches.map(mesh=>{
   mesh.getMatrixAt(0,matrix);
   mesh.geometry.computeBoundingBox();
   return mesh.geometry.boundingBox!.clone().applyMatrix4(matrix).min.y;
  }));
  expect(low).toBeCloseTo(.23,2);
  expect(points[0].y).toBe(5);
  expect(layer.update(points,view,true).size).toBe(0);expect(batches.every(b=>b.count===0)).toBe(true);
 }finally{layer.dispose();mock.mockRestore();vi.unstubAllGlobals();}
});

test('a missing render asset never hides the current geometry or retries on each update',async()=>{
 const mock=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockRejectedValue(Error('offline'));
 const layer=new LitterBinDetail(),view={x:0,z:0};
 try{
  expect(layer.update([view],view,false).size).toBe(0);
  await Promise.resolve();
  expect(layer.update([view],view,false).size).toBe(0);expect(mock).toHaveBeenCalledTimes(1);
 }finally{layer.dispose();mock.mockRestore();}
});
