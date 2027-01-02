// @vitest-environment jsdom
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD as tirana} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {ReferenceFacades} from './ReferenceFacades';

const ids=['535208028','469978008','236569963'];
for(const [label,world] of [['Tirana 27',tirana],['Racing',racing]] as const){
  it(label+' mounts the mapped central buildings once and releases the merged geometry and materials',()=>{
    const sites=world.buildings.filter(b=>ids.includes(b.id));
    const saved=JSON.stringify(sites);
    const layer=new ReferenceFacades(world,new Set(ids));
    try{
      expect(layer.group.children.map(g=>g.userData.osmWay).sort()).toEqual([...ids].sort());
      const resources=new Set<T.BufferGeometry|T.Material>();
      for(const group of layer.group.children){
        expect(group.children.length).toBeLessThanOrEqual(8);
        let triangles=0;
        for(const part of group.children){
          const mesh=part as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
          expect(mesh.isMesh).toBe(true);
          resources.add(mesh.geometry);resources.add(mesh.material);
          triangles+=mesh.geometry.attributes.position.count/3;
        }
        expect(triangles).toBeGreaterThan(3500);
        expect(triangles).toBeLessThan(6600);
      }
      const releases=[...resources].map(r=>vi.spyOn(r,'dispose'));
      layer.update({x:4500,z:5000});
      expect(layer.group.children.every(g=>!g.visible)).toBe(true);
      layer.update({x:0,z:0},true);
      expect(layer.group.children.every(g=>g.visible)).toBe(true);
      layer.dispose();layer.dispose();
      for(const release of releases)expect(release).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(sites)).toEqual(saved);
    }finally{layer.dispose();}
  });
}

it('keeps ETC glazing reflective at night without changing the other curtain walls',()=>{
  const layer=new ReferenceFacades(tirana,new Set(ids),{etcCurtainFinish:true});
  const defaultLayer=new ReferenceFacades(tirana,new Set(ids));
  try{
    const meshes=(id:string)=>layer.group.children.find(g=>g.userData.osmWay===id)!.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
    // These three colours are also used on Taivani, including the dark bands.
    for(const colour of [0x28434a,0x345663,0x435c68]){
      const prior=defaultLayer.group.children.find(g=>g.userData.osmWay==='535208028')!.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
      const old=prior.find(m=>m.material.color.getHex()===colour)!.material;
      expect(old.userData.environmentWindow).toBe(true);
      const etc=meshes('535208028').find(m=>m.material.color.getHex()===colour)!.material;
      const taivani=meshes('236569963').find(m=>m.material.color.getHex()===colour)!.material;
      expect(etc).not.toBe(taivani);
      expect(etc.roughness).toBe(taivani.roughness);
      expect(etc.metalness).toBe(taivani.metalness);
      expect(etc.userData.environmentWindow).toBeUndefined();
      expect(etc.emissive.getHex()).toBe(0);
      expect(taivani.userData.environmentWindow).toBe(colour===0x435c68?undefined:true);
    }
  }finally{layer.dispose();defaultLayer.dispose();}
});

it('Taivani lights only the existing roof ribbon and cupola at night, without sharing material state',()=>{
  const layer=new ReferenceFacades(tirana,new Set(ids));
  try{
    const meshes=(id:string)=>layer.group.children.find(g=>g.userData.osmWay===id)!.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
    const local=meshes('236569963');
    const ribbon=local.find(m=>m.material.name==='taivani:roof-edge-light')!;
    const cupola=local.find(m=>m.material.name==='taivani:cupola-glass')!;
    const other=ids.filter(id=>id!=='236569963').flatMap(meshes);
    expect(ribbon).toBeDefined();expect(cupola).toBeDefined();
    expect(ribbon.castShadow).toBe(false);
    expect(ribbon.geometry.attributes.position.count/3).toBeLessThanOrEqual(250);
    expect(other.every(m=>m.material!==cupola.material&&m.material!==ribbon.material)).toBe(true);
    expect(cupola.material.userData.environmentWindow).toBeUndefined();
    const day=()=>{
      expect(ribbon.material.visible).toBe(false);
      expect(ribbon.material.emissiveIntensity).toBe(0);
      expect(cupola.material.emissiveIntensity).toBe(0);
      expect(cupola.material.color.getHex()).toBe(0x435c68);
    };
    day();
    layer.update({x:-94,z:315},true,.5);
    expect(ribbon.material.visible).toBe(true);
    expect(ribbon.material.emissiveIntensity).toBeGreaterThan(0);
    expect(ribbon.material.emissiveIntensity).toBeLessThan(2.2);
    layer.update({x:-94,z:315},false,1);
    expect(ribbon.material.emissiveIntensity).toBeCloseTo(2.2);
    expect(cupola.material.emissiveIntensity).toBeCloseTo(.42);
    expect(local.filter(m=>m.material.name.startsWith('taivani:'))).toHaveLength(2);
    layer.update({x:4500,z:5000},true,1);
    expect(ribbon.parent!.visible).toBe(false);
    layer.update({x:-94,z:315},true,Number.NaN);
    day();
    expect(ribbon.parent!.visible).toBe(true);
    layer.update({x:-94,z:315},false,1);
    layer.update({x:-94,z:315},false,0);
    day();
  }finally{layer.dispose();}
});
