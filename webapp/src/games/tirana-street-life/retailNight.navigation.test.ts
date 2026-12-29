// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {afterEach, expect, it, vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {TradeSignLayer} from './TradeSignLayer';
import {DimensionalSigns} from './DimensionalSigns';
import {doorHours} from './shopHours';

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

it('dims scheduled Career reliefs independently, then restores daylight without reloading the brand',async()=>{
  const scene=new T.Group(),map=new T.Texture();
  const logo=new T.MeshStandardMaterial({map}),rim=new T.MeshStandardMaterial();
  const artwork=new T.Mesh(new T.PlaneGeometry(),logo);
  artwork.name='logo';
  scene.add(artwork,new T.Mesh(new T.BoxGeometry(),rim));
  const dispose=vi.spyOn(map,'dispose');
  const load=vi.spyOn(GLTFLoader.prototype,'load').mockImplementation((_,loaded)=>loaded({scene} as GLTF));
  vi.spyOn(doorHours,'has').mockImplementation(id=>id==='branch-a');
  let light=1.4;
  const layer=new DimensionalSigns(false,id=>light*(id==='branch-a'?.06:1));
  const viewer={x:0,z:0};
  try{
    layer.update(0,viewer);
    await Promise.resolve();
    layer.update(1,viewer);
    const face=(id:string)=>(layer.group.getObjectByName(id)!.getObjectByName('logo') as T.Mesh).material as T.MeshStandardMaterial;
    const scheduled=face('branch-a'),other=face('branch-b');
    expect(scheduled).not.toBe(other);
    expect(other).toBe(logo);
    expect(scheduled.emissiveMap).toBe(map);
    expect(scheduled.emissiveIntensity).toBeCloseTo(.084);
    expect(other.emissiveIntensity).toBeCloseTo(1.4);
    expect(rim.emissiveMap).toBeNull();
    const release=vi.spyOn(scheduled,'dispose');
    light=0;
    layer.update(2,viewer,true);
    expect(scheduled.emissiveIntensity).toBe(0);
    expect(other.emissiveIntensity).toBe(0);
    layer.update(3,{x:400,z:400});
    expect(release).toHaveBeenCalledTimes(1);
    expect(dispose).not.toHaveBeenCalled();
    layer.update(4,viewer);
    expect(load).toHaveBeenCalledTimes(1);
    expect(face('branch-a').map).toBe(map);
  }finally{layer.dispose();}
  expect(dispose).toHaveBeenCalledTimes(1);
});
