// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {afterEach, expect, it, vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {TradeSignLayer} from './TradeSignLayer';
import {DimensionalSigns} from './DimensionalSigns';

// Isolate asset loading and reuse from the full map. Two storefronts use
// the same relief model and must share one material and one logo texture.
vi.mock('./registry.mjs',()=>({STREET_LIFE:{storefronts:[
  {id:'branch-a',name:'SPAR',x:0,z:0},{id:'branch-b',name:'SPAR',x:3,z:0}
]}}));
vi.mock('../tirana-neighbourhood/data.mjs',()=>({NEIGHBOURHOOD:{storefronts:[]}}));
vi.mock('../tirana-city-source/businessSignRegistry.mjs',()=>({BUSINESS_SIGNS:[]}));
vi.mock('../tirana-city-source/registry.mjs',()=>({CITY_PLACES:{sites:[]}}));
vi.mock('../tirana-city-source/sourceData.mjs',()=>({CITY_SOURCE:{}}));
vi.mock('../tiranastreets/shared/world.mjs',()=>({WORLD:{}}));
afterEach(()=>vi.restoreAllMocks());

for(const timing of ['before','after']){
  it('lights only the authored trade diffusers when night starts '+timing+' the GLB resolves',async()=>{
    const file=await readFile(new URL('../../../public/assets/tirana-streets/signs/night-trade-signs.glb',import.meta.url));
    const asset=await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer,'');
    const request=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValue(asset);
    const layer=new TradeSignLayer();
    try{
      if(timing==='before')layer.setNightRetail();
      const sign={kind:'Pharmacy' as const,x:0,y:2,z:0,depth:1};
      expect(layer.add(sign,new T.Matrix4(),20,false)).toBe(false);
      await vi.waitFor(()=>expect(layer.ready).toBe(true));
      const meshes=layer.group.children as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[];
      const lights=meshes.map(m=>m.material).filter(m=>m.emissive.getHex()!==0);
      expect(lights).toHaveLength(2);
      if(timing==='after')expect(lights.every(m=>m.emissiveIntensity===0)).toBe(true);
      layer.setNightRetail();
      expect(lights.map(m=>m.emissiveIntensity).sort()).toEqual([.34,.62]);
      expect(meshes.filter(m=>m.material.emissive.getHex()===0).every(m=>!m.material.emissiveMap)).toBe(true);
      expect(layer.add(sign,new T.Matrix4(),20,true)).toBe(true);
      expect(request).toHaveBeenCalledTimes(1);
    }finally{layer.dispose();}
  });

  it('lights shared relief artwork without changing its trim when night starts '+timing+' streaming',async()=>{
    const scene=new T.Group(), map=new T.Texture();
    const logo=new T.MeshStandardMaterial({map}),rim=new T.MeshStandardMaterial();
    scene.add(new T.Mesh(new T.PlaneGeometry(),logo),new T.Mesh(new T.BoxGeometry(),rim));
    const dispose=vi.spyOn(map,'dispose');
    const load=vi.spyOn(GLTFLoader.prototype,'load').mockImplementation((_,loaded)=>loaded({scene} as GLTF));
    const layer=new DimensionalSigns();
    try{
      if(timing==='before')layer.setNightRetail();
      const viewer={x:0,z:0};
      layer.update(0,viewer);
      await Promise.resolve();
      layer.update(1,viewer);
      expect(load).toHaveBeenCalledTimes(1);
      expect(layer.group.children).toHaveLength(2);
      if(timing==='after')expect(logo.emissiveMap).toBeNull();
      layer.setNightRetail();
      expect(logo.emissiveMap).toBe(map);
      expect(logo.emissive.getHex()).toEqual(logo.color.getHex());
      expect(logo.emissiveIntensity).toBeGreaterThan(0);
      expect(rim.emissive.getHex()).toBe(0);
      const version=logo.version;
      layer.setNightRetail();
      expect(logo.version).toBe(version);
    }finally{layer.dispose();}
    expect(dispose).toHaveBeenCalledTimes(1);
  });
}
