import {readFile} from 'node:fs/promises';
import {expect,test,vi} from 'vitest';
import {Box3,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {BikeVisuals} from './BikeVisuals';
import {collectRollingWheels} from './rollingWheels';
import {groundHeight} from '../tirana-east/terrainCore.mjs';

const files=new URL('../../../public/assets/tirana-streets/city-mobility/',import.meta.url);
test('normal quality loads both real detailed GLBs and advances only their wheel pivots',async()=>{
 const mock=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(async function(this:GLTFLoader,url){
  const bytes=await readFile(new URL(url.split('/').at(-1)!,files));
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length) as ArrayBuffer,'');
 });
 const fleet=new BikeVisuals();
 const a={id:'a',x:0,z:0,heading:0,bikeType:'city-bicycle'};
 const b={id:'b',x:2,z:0,heading:0,bikeType:'street-motorcycle'};
 try{
  fleet.update([a,b],a,1/60);
  await vi.waitFor(()=>expect(mock.mock.results.filter(r=>r.type==='return')).toHaveLength(2));
  await Promise.all(mock.mock.results.map(r=>r.value));
  fleet.update([a,b],a,1/60);
  for(const [entity,wanted] of [[a,1.78],[b,1.98]] as const){
   const root=fleet.getRoot(entity.id)!;
   expect(root.userData.bikeAsset).toBe(entity.bikeType+'-detail');
   const bounds=new Box3().setFromObject(root),size=bounds.getSize(new Vector3());
   expect(Math.abs(size.z-wanted)).toBeLessThan(.015);
   expect(Math.abs(bounds.min.y-groundHeight(entity.x,entity.z)-.03)).toBeLessThan(.025);
   const wheels=collectRollingWheels(root);
   expect(wheels).toHaveLength(2);
   const rest=wheels.map(w=>w.pivot.quaternion.clone());
   entity.z-=.08;
   fleet.update([a,b],a,1/60);
   expect(wheels.every((w,i)=>w.pivot.quaternion.angleTo(rest[i])>.1)).toBe(true);
   let parts=0;root.traverse(node=>{if('isMesh' in node)parts++;});
   expect(parts).toBeLessThanOrEqual(16);
  }
 }finally{fleet.dispose();mock.mockRestore();}
});
