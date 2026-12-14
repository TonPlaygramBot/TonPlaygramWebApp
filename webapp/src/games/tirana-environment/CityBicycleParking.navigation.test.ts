// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {expect,it,vi} from 'vitest';
import {InstancedMesh,Matrix4} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {KavajaRackLayer,KAVAJA_BICYCLE_ASSET} from './KavajaRackLayer';

const zogu={x:-98.074,z:-416.07};
const zoguId='node/11129846682';
it('clips the whole new site for racing or an added tree',()=>{
 const {x,z}=zogu;
 const tree=new KavajaRackLayer(WORLD,[zogu]);
 const race=new KavajaRackLayer(WORLD,[],{profile:'racing',track:{points:[[x-6,z],[x+6,z]],width:4}});
 try{
  for(const layer of [tree,race]){
   expect(layer.sites.some(s=>s.id===zoguId)).toBe(false);
   expect(layer.sites.length).toBeGreaterThan(35);
  }
 }finally{tree.dispose();race.dispose();}
});

it('instances the actual parking glTF around its source pin and retires both batches',async()=>{
 if(!globalThis.ProgressEvent)vi.stubGlobal('ProgressEvent',class extends Event{});
 const text=await readFile(new URL('../../../public'+KAVAJA_BICYCLE_ASSET,import.meta.url),'utf8');
 const spy=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(function(this:GLTFLoader,url){
  expect(url).toBe(KAVAJA_BICYCLE_ASSET);
  return this.parseAsync(text,'');
 });
 const layer=new KavajaRackLayer(WORLD,[]);
 try {
  layer.update(1,zogu);
  await spy.mock.results[0].value;
  layer.update(2,zogu);
  const batch=layer.group.children.find(m=>m.name==='stands') as InstancedMesh;
  const site=layer.sites.find(s=>s.id===zoguId)!;
  expect(batch.visible).toBe(true);
  expect(site.count).toBe(3);
  const matrix=new Matrix4();
  batch.getMatrixAt(1,matrix);
  expect(matrix.elements[12]).toBeCloseTo(zogu.x,3);
  expect(matrix.elements[14]).toBeCloseTo(zogu.z,3);
  expect(matrix.elements[13]).toBeCloseTo(.08,3);
  layer.update(3,{x:1e5,z:1e5},true);
  expect(batch.count).toBe(0);
  expect(spy).toHaveBeenCalledOnce();
 }finally{layer.dispose();spy.mockRestore();vi.unstubAllGlobals();}
 expect(layer.group.children).toHaveLength(0);
});
