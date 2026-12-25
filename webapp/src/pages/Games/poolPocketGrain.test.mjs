// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {createPocketGrainPixels} from './poolPocketGrain.js';
const code=await readFile(new URL('./PoolRoyale.jsx',import.meta.url),'utf8');
const from=(a,b)=>{const i=code.indexOf(a),j=code.indexOf(b,i+a.length);if(i<0||j<i)throw Error('source anchor '+a);return code.slice(i,j);};
function fixture(){
 let canvases=0;
 const document={createElement(){canvases++;return {width:0,height:0,getContext(){return {createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(image){this.image=image}}}};}};
 const factory=from('let canonicalPocketGrainTile=null','const registerPocketPlasticConsumer')+from('const applyPocketPlasticTextureDefaults','const broadcastPocketPlasticTextures');
 const f=new Function('THREE','document','createPocketGrainPixels',`
 const POCKET_PLASTIC_TEXTURE_REPEAT={x:1,y:1},POCKET_PLASTIC_TEXTURE_ANISOTROPY=8;
 const getRuntimePocketTextureSize=()=>2048,resolveTextureAnisotropy=()=>4;
 const applySRGBColorSpace=t=>{t.colorSpace=THREE.SRGBColorSpace;};
 ${factory}
 return {createProceduralPocketPlasticTextures,applyPocketPlasticTextureDefaults};
 `)(THREE,document,createPocketGrainPixels);
 return {...f,canvases:()=>canvases};
}
describe('Pool pocket micrograin tile',()=>{
 it('is deterministic, periodic and coherent across map channels',()=>{
  const size=512,a=createPocketGrainPixels(size),b=createPocketGrainPixels(size);
  for(const key of ['map','roughness','normal']){expect(a[key].length).toBe(size*size*4);expect(Buffer.compare(Buffer.from(a[key]),Buffer.from(b[key]))).toBe(0);}
  let sum=0,seam=0,inner=0,minZ=255;
  for(let y=0;y<size;y++){
   for(let x=0;x<size;x++){const i=4*(y*size+x);sum+=a.map[i];minZ=Math.min(minZ,a.normal[i+2]);}
   seam+=Math.abs(a.map[y*size*4]-a.map[(y*size+size-1)*4]);
   inner+=Math.abs(a.map[(y*size+128)*4]-a.map[(y*size+129)*4]);
  }
  expect(minZ).toBeGreaterThanOrEqual(250);expect(sum/(size*size)).toBeGreaterThan(29);expect(sum/(size*size)).toBeLessThan(33);
  expect(seam/size).toBeLessThan(inner/size+1);
 });
 it('shares three 512 sources across both quality tiers and preserves effective density',()=>{
  const f=fixture(),low=f.createProceduralPocketPlasticTextures({size:2048}),high=f.createProceduralPocketPlasticTextures({size:4096});
  expect(f.canvases()).toBe(3);
  for(const k of ['map','normal','roughness']){
   expect(low[k].source).toBe(high[k].source);expect(low[k].image.width).toBe(512);
   expect(low[k].repeat.toArray()).toEqual([4,4]);expect(high[k].repeat.toArray()).toEqual([8,8]);
   for(let i=0;i<50;i++)f.applyPocketPlasticTextureDefaults(high[k],{isColor:k==='map'});
   expect(high[k].repeat.toArray()).toEqual([8,8]);
   const clone=high[k].clone();expect(clone.source).toBe(high[k].source);
   expect(clone.userData.poolPocketGrainRepeatScale).toBe(8);
  }
  f.applyPocketPlasticTextureDefaults(high.map,{isColor:true,repeat:{x:.5,y:2}});
  expect(high.map.repeat.toArray()).toEqual([4,16]);expect(high.map.colorSpace).toBe(THREE.SRGBColorSpace);expect(high.normal.colorSpace).toBe(THREE.NoColorSpace);
 });
});
