import {grassSurface} from './grassSurface';
import {deferredSurfaceFinish} from './deferredSurfaceFinish.mjs';
import * as T from 'three';

const surfaceSlots=[['diff','map'],['nor_gl','normalMap'],['rough','roughnessMap']] as const;
type SurfaceSlot = typeof surfaceSlots[number][1];

type Surface = {
  source:T.Texture;
  copies:Map<T.Texture,Set<T.MeshStandardMaterial>>;
  settledBindings:Map<T.Texture,Set<()=>void>>;
  failed:boolean;
};

// TextureLoader normally creates a different Source for every call, even on
// an HTTP cache hit. Texture views share the decoded Source (and Three's
// GPU allocation when sampler settings match) but keep transforms and the
// dispose event local to each terrain, street, roof or bridge layer.
const images=new Map<string,Surface>();
function surfaceCopy(url:string,slot:SurfaceSlot){
  let entry=images.get(url);
  if(!entry){
    const copies:Surface['copies']=new Map();
    const settledBindings:Surface['settledBindings']=new Map();
    let shared:Surface|undefined;
    let failed=false;
    const source=new T.TextureLoader().load(url,()=>{
      for(const texture of copies.keys())texture.needsUpdate=true;
      for(const bindings of settledBindings.values())for(const bind of bindings)bind();
      settledBindings.clear();
    },undefined,()=>{
      failed=true;
      if(shared){
        if(images.get(url)===shared)images.delete(url);
        shared.failed=true;
      }
      for(const bindings of settledBindings.values())for(const bind of bindings)bind();
      settledBindings.clear();
      for(const owners of copies.values())for(const material of owners)material.userData.textureError=url;
    });
    entry=shared={source,copies,settledBindings,failed};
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
  return {entry,texture,owners,url};
}

export class EnvironmentMaterials {
  private materials = new Set<T.MeshStandardMaterial>();
  private cache = new Map<string,ReturnType<typeof surfaceCopy>>();
  private dead = false;
  private asphaltFallbacks:T.DataTexture[]=[];
  private finishes = new Map<T.MeshStandardMaterial, {cancel():void}>();
  // Enable finishOnlyWhenReady when scenery may draw during a cold start.
  // That keeps the authored tints and procedural grass until the maps arrive.
  constructor(private loadTextures = true,private finishOnlyWhenReady = false) {}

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
    this.bind(material,asset,legacy,surfaceSlots);
  }

  /** Keep an existing albedo (such as the square's authored mosaic).
   * A separate sampler view can repeat the fine grain at a different scale
   * without changing how other meshes using this same scan are tiled. */
  applyGrain(material:T.MeshStandardMaterial,asset:string,repeat:number) {
    this.bind(material,asset,false,surfaceSlots.slice(1),repeat);
  }

  /** The race ribbon and surrounding city ship the same 1K scans. Share
   * their decoded sources, keeping each owner's filtering and lifetime.
   * Always bind all slots before the first draw. A late JPEG replaces a
   * sampler, never the dimensions of an already allocated WebGL texture. */
  bindAsphalt(
    bind:(key:SurfaceSlot, texture:T.Texture, index:number, loaded:boolean)=>void,
    raceAnisotropy?:number
  ){
    if(!this.loadTextures || this.dead)return;
    const racing=raceAnisotropy!==undefined;
    surfaceSlots.forEach(([suffix,key],index)=>{
      const read=(folder:'tirana-streets'|'kart-royale')=>{
        const url='/assets/'+folder+'/asphalt-'+suffix+'.jpg';
        let view=this.cache.get(url);
        if(!view){
          view=surfaceCopy(url,key);
          if(racing)view.texture.anisotropy=Math.min(8,raceAnisotropy);
          this.cache.set(url,view);
        }
        const {entry,texture}=view;
        const publish=()=>{
          if(this.dead)return;
          if(!entry.failed && entry.source.image)bind(key,texture,index,true);
          else if(racing && folder==='tirana-streets')read('kart-royale');
        };
        if(!entry.failed && entry.source.image){publish();return;}
        if(folder==='tirana-streets'){
          const grey=racing?(index===0?93:237):255;
          const pixel=new T.DataTexture(new Uint8Array(index===1?[128,128,255,255]:[grey,grey,grey,255]),1,1);
          pixel.colorSpace=texture.colorSpace;
          pixel.wrapS=pixel.wrapT=T.RepeatWrapping;
          pixel.needsUpdate=true;
          this.asphaltFallbacks.push(pixel);
          bind(key,pixel,index,false);
        }
        if(entry.failed)publish();
        else {
          let pending=entry.settledBindings.get(texture);
          if(!pending)entry.settledBindings.set(texture,pending=new Set());
          pending.add(publish);
        }
      };
      read('tirana-streets');
    });
  }

  private bind(material:T.MeshStandardMaterial,asset:string,legacy:boolean,slots:readonly (typeof surfaceSlots[number])[],repeat=1){
    if (!this.loadTextures || this.dead) return;
    const bindFinish=this.finishOnlyWhenReady?this.deferFinish(material,slots.length):undefined;
    const base = `/assets/tirana-streets/${legacy ? 'materials' : 'environment'}/`;
    for (const [suffix, key] of slots) {
      const url = `${base}${asset}-${suffix}.jpg`;
      const sampler=repeat===1?url:url+'#'+repeat;
      let copy = this.cache.get(sampler);
      if (!copy) {
        copy=surfaceCopy(url,key);
        copy.texture.repeat.setScalar(repeat);
        this.cache.set(sampler,copy);
      }
      copy.owners.add(material);
      if(copy.entry.failed)material.userData.textureError=url;
      if(!bindFinish)material[key]=copy.texture;
      else if(copy.entry.failed||copy.entry.source.image)bindFinish(key,copy);
      else {
        // Keep a valid tinted material while optional textures are incomplete.
        // On some drivers the unfinished samplers otherwise look black.
        let bindings=copy.entry.settledBindings.get(copy.texture);
        if(!bindings)copy.entry.settledBindings.set(copy.texture,bindings=new Set());
        const waiting=copy;
        bindings.add(()=>bindFinish(key,waiting));
      }
    }
    material.needsUpdate = true;
  }

  private deferFinish(material:T.MeshStandardMaterial,total:number) {
    this.finishes.get(material)?.cancel();
    const finish=deferredSurfaceFinish<SurfaceSlot,T.Texture>(total,maps=>{
      if(this.dead)return;
      for(const [slot,texture] of maps)material[slot]=texture;
      material.needsUpdate=true;
    },()=>this.finishes.delete(material));
    this.finishes.set(material,finish);
    return (key:SurfaceSlot,copy:ReturnType<typeof surfaceCopy>)=>
      finish.settle(key,!copy.entry.failed&&copy.entry.source.image?copy.texture:undefined);
  }

  dispose() {
    if (this.dead) return;
    this.dead = true;
    for(const pixel of this.asphaltFallbacks)pixel.dispose();
    this.asphaltFallbacks.length=0;
    for(const finish of this.finishes.values())finish.cancel();
    this.finishes.clear();
    for(const {url,entry,texture} of this.cache.values()){
      entry.copies.delete(texture);
      entry.settledBindings.delete(texture);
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
