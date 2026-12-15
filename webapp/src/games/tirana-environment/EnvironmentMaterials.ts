import {grassSurface} from './grassSurface';
import * as T from 'three';

type Surface = {
  source:T.Texture;
  copies:Map<T.Texture,Set<T.MeshStandardMaterial>>;
  failed:boolean;
};

// TextureLoader normally creates a different Source for every call, even on
// an HTTP cache hit. Texture views share the decoded Source (and Three's
// GPU allocation when sampler settings match) but keep transforms and the
// dispose event local to each terrain, street, roof or bridge layer.
const images=new Map<string,Surface>();
function surfaceCopy(url:string,slot:'map'|'normalMap'|'roughnessMap'){
  let entry=images.get(url);
  if(!entry){
    const copies:Surface['copies']=new Map();
    let shared:Surface|undefined;
    let failed=false;
    const source=new T.TextureLoader().load(url,()=>{
      for(const texture of copies.keys())texture.needsUpdate=true;
    },undefined,()=>{
      failed=true;
      if(shared){
        if(images.get(url)===shared)images.delete(url);
        shared.failed=true;
      }
      for(const owners of copies.values())for(const material of owners)material.userData.textureError=url;
    });
    entry=shared={source,copies,failed};
    if(!entry.failed)images.set(url,entry);
  }
  // Texture.copy marks an unloaded image dirty, triggering a premature GPU
  // upload. Signal readiness exactly once per live view, including late joins.
  const texture=new T.Texture();
  texture.source=entry.source.source;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=slot==='map'?8:slot==='normalMap'?4:2;
  if(slot==='map')texture.colorSpace=T.SRGBColorSpace;
  if(entry.source.image)texture.needsUpdate=true;
  const owners=new Set<T.MeshStandardMaterial>();
  entry.copies.set(texture,owners);
  return {entry,texture,owners};
}

export class EnvironmentMaterials {
  private materials = new Set<T.MeshStandardMaterial>();
  private cache = new Map<string,ReturnType<typeof surfaceCopy>>();
  private dead = false;
  constructor(private loadTextures = true) {}

  create(asset: string, color: T.ColorRepresentation = 0xffffff, legacy = false) {
    const material = new T.MeshStandardMaterial({color, roughness: .95});
    material.name = `Tirana PBR:${asset}`;
    this.materials.add(material);
    this.apply(material, asset, legacy);
    return material;
  }

  apply(material: T.MeshStandardMaterial, asset: string, legacy = false) {
    material.userData.environmentSurface = true;
    material.normalScale.set(.35, .35);
    if(asset==='grass_path_2')grassSurface(material);
    if (!this.loadTextures || this.dead) return;
    const base = `/assets/tirana-streets/${legacy ? 'materials' : 'environment'}/`;
    for (const [suffix, key] of [['diff', 'map'], ['nor_gl', 'normalMap'], ['rough', 'roughnessMap']] as const) {
      const url = `${base}${asset}-${suffix}.jpg`;
      let copy = this.cache.get(url);
      if (!copy) {
        copy=surfaceCopy(url,key);
        this.cache.set(url,copy);
      }
      copy.owners.add(material);
      if(copy.entry.failed)material.userData.textureError=url;
      material[key] = copy.texture;
    }
    material.needsUpdate = true;
  }

  dispose() {
    if (this.dead) return;
    this.dead = true;
    for(const [url,{entry,texture}] of this.cache){
      entry.copies.delete(texture);
      texture.dispose();
      if(!entry.copies.size){
        if(images.get(url)===entry)images.delete(url);
        entry.source.dispose();
      }
    }
    this.materials.forEach(m => m.dispose());
    this.materials.clear(); this.cache.clear();
  }
}
