import * as T from 'three';
import {createIllustratedSurfaceTexture,illustratedSurfaceFamily} from './illustratedSurface';

/** One owner per layer; asynchronous image completions cannot resurrect a scene. */
export class EnvironmentMaterials {
  private textures = new Set<T.Texture>();
  private materials = new Set<T.MeshStandardMaterial>();
  private cache = new Map<string, T.Texture>();
  private dead = false;
  constructor(private loadTextures = true, private illustrated = false) {}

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
    if (!this.loadTextures || this.dead) return;
    if(this.illustrated){
      const family=illustratedSurfaceFamily(asset),key='illustrated:'+family;
      let texture=this.cache.get(key);
      if(!texture){texture=createIllustratedSurfaceTexture(asset);this.cache.set(key,texture);this.textures.add(texture);}
      const authored=material.map;
      if(authored&&!authored.name.startsWith('Tirana illustrated: ')){
        // The GLB keeps custody of its UV layout, though its photo pixels are gone.
        const key=JSON.stringify([family,authored.channel,authored.offset.toArray(),authored.repeat.toArray(),
          authored.center.toArray(),authored.rotation,authored.wrapS,authored.wrapT,authored.flipY,
          authored.matrixAutoUpdate,authored.matrixAutoUpdate?null:authored.matrix.elements]);
        let view=this.cache.get(key);
        if(!view){
          view=texture.clone();view.channel=authored.channel;
          view.offset.copy(authored.offset);view.repeat.copy(authored.repeat);view.center.copy(authored.center);
          view.rotation=authored.rotation;view.wrapS=authored.wrapS;view.wrapT=authored.wrapT;view.flipY=authored.flipY;
          view.matrixAutoUpdate=authored.matrixAutoUpdate;view.matrix.copy(authored.matrix);view.needsUpdate=true;
          this.cache.set(key,view);this.textures.add(view);
        }
        texture=view;
      }
      material.map=texture;material.normalMap=null;material.roughnessMap=null;material.aoMap=null;
      material.roughness=.94;material.needsUpdate=true;
      return;
    }
    const base = `/assets/tirana-streets/${legacy ? 'materials' : 'environment'}/`;
    for (const [suffix, key] of [['diff', 'map'], ['nor_gl', 'normalMap'], ['rough', 'roughnessMap']] as const) {
      const url = `${base}${asset}-${suffix}.jpg`;
      let texture = this.cache.get(url);
      if (!texture) {
        texture = new T.TextureLoader().load(url, loaded => {
          if (this.dead) loaded.dispose();
        }, undefined, () => { if (!this.dead) material.userData.textureError = url; });
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        texture.anisotropy = 4;
        if (key === 'map') texture.colorSpace = T.SRGBColorSpace;
        this.cache.set(url, texture);
        this.textures.add(texture);
      }
      material[key] = texture;
    }
    material.needsUpdate = true;
  }

  dispose() {
    if (this.dead) return;
    this.dead = true;
    this.textures.forEach(t => t.dispose());
    this.materials.forEach(m => m.dispose());
    this.textures.clear(); this.materials.clear(); this.cache.clear();
  }
}
