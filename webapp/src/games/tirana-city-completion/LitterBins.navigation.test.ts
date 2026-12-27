// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {expect,it,vi} from 'vitest';
import {Box3,Group,InstancedMesh,Matrix4} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {STREET_BASKETS} from '../tiranastreets-november/streetBasketsData.mjs';
import {CITY_COMPLETION} from './data.mjs';
import {LitterBins} from './LitterBins';

const bins=CITY_COMPLETION.fixtures.filter(p=>p.kind==='litter_bin');
const sites=STREET_BASKETS.map(([id,x,z])=>bins.find(p=>p.id===id&&p.x===x&&p.z===z)!);
const meshes=(group:Group)=>group.children as InstancedMesh[];

it('all slatted sites match one shared mapped bin, including exact coordinates',()=>{
 expect(bins).toHaveLength(85);
 expect(sites).toHaveLength(16);
 expect(sites.every(Boolean)).toBe(true);
 expect(new Set(sites).size).toBe(16);
 for(const site of sites)expect(bins.filter(p=>site.x===p.x&&site.z===p.z)).toEqual([site]);
});

it('uses one model per site on loaded paving, with shared distance, battery and disposal behavior',async()=>{
 vi.stubGlobal('self',globalThis);
 vi.stubGlobal('createImageBitmap',async()=>({width:256,height:256,close(){}}));
 const load=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(async function(this:GLTFLoader,url){
  const bytes=await readFile(new URL('../../../public'+url,import.meta.url));
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length) as ArrayBuffer,'');
 });
 const layer=new LitterBins(true);
 const [regular,slatted]=layer.group.children as Group[];
 const p=sites[0],points=[p],bases=new Map([[p,.21]]);
 try{
  expect(layer.update(points,p,true,bases).size).toBe(0);
  expect(load).not.toHaveBeenCalled();
  expect(layer.update(points,p,false,bases).size).toBe(0);
  await Promise.all(load.mock.results.map(result=>result.value));
  expect([...layer.update(points,p,false,bases)]).toEqual(points);
  expect(meshes(regular).every(mesh=>!mesh.visible&&mesh.count===0)).toBe(true);
  expect(meshes(slatted)).toHaveLength(3);
  const box=new Box3(),matrix=new Matrix4();
  const disposed=meshes(slatted).map(mesh=>{
   expect(mesh.count).toBe(1);
   mesh.getMatrixAt(0,matrix);
   mesh.geometry.computeBoundingBox();
   box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(matrix));
   return vi.spyOn(mesh.geometry,'dispose');
  });
  expect(box.min.y).toBeCloseTo(.21,4);
  expect(box.max.y).toBeCloseTo(1.03,4);
  expect(layer.update(points,{x:p.x,z:p.z+25},false,bases).size).toBe(1);
  expect(meshes(regular).every(mesh=>mesh.count===1)).toBe(true);
  expect(meshes(slatted).every(mesh=>mesh.count===0)).toBe(true);
  expect(layer.update([],p,false,bases).size).toBe(0); // no eligible position after race exclusion
  expect(meshes(regular).every(mesh=>mesh.count===0)).toBe(true);
  layer.update(points,p,false,bases);
  expect(layer.update(points,p,true,bases).size).toBe(0);
  expect(meshes(slatted).every(mesh=>mesh.count===0)).toBe(true);
  layer.dispose();layer.dispose();
  for(const dispose of disposed)expect(dispose).toHaveBeenCalledTimes(1);
 }finally{layer.dispose();load.mockRestore();vi.unstubAllGlobals();}
});
