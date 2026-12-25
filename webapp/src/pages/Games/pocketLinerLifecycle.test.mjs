// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {describe,it,expect} from 'vitest';
import * as THREE from 'three';

const code=await readFile(new URL('./PoolRoyale.jsx',import.meta.url),'utf8');
function block(a,b){
  const start=code.indexOf(a),end=code.indexOf(b,start+a.length);
  if(start<0||end<start)throw new Error('Production source not found: '+a);
  return code.slice(start,end);
}
function fixture(){
  const cache={map:new THREE.DataTexture(new Uint8Array([80,80,80,255]),1,1),normal:new THREE.DataTexture(new Uint8Array([128,128,255,255]),1,1),roughness:new THREE.DataTexture(new Uint8Array([180,180,180,255]),1,1)};
  const registered=new Set();
  const source=[
    block('const POCKET_LINER_PRESETS','const toHexColor'),
    block('function clonePoolRoyaleMaterialTexture','function scalePoolRoyaleExternalClothTextureRepeats'),
    block('function copyPoolRoyaleMaterialLook','function getPoolRoyaleShowoodWoodSurfaceForFinish'),
    block('function applyPoolRoyaleShowoodPocketJawMaterial','function classifyPoolRoyaleShowoodReferencePart')
  ].join('\n');
  const build=new Function('THREE','cache','registered',
    `const ensurePocketPlasticTextures=()=>cache;
     const resolveTextureAnisotropy=()=>4;
     const POCKET_PLASTIC_NORMAL_SCALE=new THREE.Vector2(.55,.55);
     const applyPocketPlasticTextureDefaults=()=>{};
     const registerPocketPlasticConsumer=xs=>xs.forEach(x=>registered.add(x));
     ${source}
     return {createPocketLinerMaterials,applyPoolRoyaleShowoodPocketJawMaterial,POCKET_LINER_OPTIONS};`);
  return {...build(THREE,cache,registered),cache,registered};
}
describe('Pool Royal Showood pocket material lifecycle',()=>{
  it('reuses cache sources without keeping copy-only donor materials',()=>{
    const f=fixture(), seen=[];
    const old=THREE.Material.prototype.dispose;
    THREE.Material.prototype.dispose=function(){seen.push(this);return old.call(this);};
    let disposedTextures=0;
    for(const t of Object.values(f.cache))t.addEventListener('dispose',()=>disposedTextures++);
    try{
      for(let i=0;i<150;i++){
        const opt=f.POCKET_LINER_OPTIONS[i%f.POCKET_LINER_OPTIONS.length];
        const target=new THREE.MeshPhysicalMaterial();
        f.applyPoolRoyaleShowoodPocketJawMaterial(target,{pocketLinerId:opt.id});
        expect(f.registered.size).toBe(0);
        expect(target.map).not.toBe(f.cache.map);
        expect(target.map.source).toBe(f.cache.map.source);
        expect(target.normalMap.source).toBe(f.cache.normal.source);
        expect(target.roughnessMap.source).toBe(f.cache.roughness.source);
        expect(target.color.getHex()).toBe(new THREE.Color(opt.baseColor).getHex());
        expect(target.roughness).toBe(opt.roughness);
        for(const t of [target.map,target.normalMap,target.roughnessMap])t.dispose();
      }
      expect(seen.length).toBe(300);
      expect(disposedTextures).toBe(0);
      const live=f.createPocketLinerMaterials(f.POCKET_LINER_OPTIONS[0]);
      expect(f.registered.has(live.jawMaterial)).toBe(true);
      expect(f.registered.has(live.rimMaterial)).toBe(true);
    }finally{THREE.Material.prototype.dispose=old;}
  });
  it('disposes both donors even if copying the appearance fails',()=>{
    const f=fixture(),events=[];
    const old=THREE.Material.prototype.dispose;
    THREE.Material.prototype.dispose=function(){events.push(this);return old.call(this);};
    try{
      const target=new THREE.MeshPhysicalMaterial();
      Object.defineProperty(target,'map',{set(){throw Error('copy failed')}});
      expect(()=>f.applyPoolRoyaleShowoodPocketJawMaterial(target,{})).toThrow('copy failed');
      expect(events.length).toBe(2);
      expect(f.registered.size).toBe(0);
    }finally{THREE.Material.prototype.dispose=old;}
  });
});
