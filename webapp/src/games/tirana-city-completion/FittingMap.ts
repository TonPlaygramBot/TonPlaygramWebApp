import * as T from 'three';

const source = {
  leaves: () => new URL('./fittings/leaves.webp',import.meta.url).href,
  zinc: () => new URL('./fittings/zinc.webp',import.meta.url).href,
  timber: () => new URL('./fittings/timber.webp',import.meta.url).href,
};
type Finish = keyof typeof source;
type Entry = {refs:number, texture:T.Texture|null, ready:boolean};
const live = new Map<Finish,Entry>();

/** The main city and complementary shop layers can be on screen together.
 * Share a single request and GPU texture. Pending/failed loads keep the
 * model's standard procedural finish, including when a scene is retired. */
export class FittingMap {
  private entry?:Entry;
  private dead=false;
  readonly map={value:null as T.Texture|null};
  readonly strength={value:0};
  constructor(private readonly name:Finish){}
  update(visible:boolean,battery:boolean){
    const name=this.name;
    if(!this.dead && visible && !battery && !this.entry && typeof document!=='undefined' && typeof document.createElementNS==='function'){
      let entry=live.get(name);
      if(!entry){
        const pending:Entry={refs:0,texture:null,ready:false};
        live.set(name,pending);
        entry=pending;
        pending.texture=new T.TextureLoader().load(source[name](),texture=>{
          if(live.get(name)!==pending)return;
          texture.colorSpace=T.SRGBColorSpace;
          texture.anisotropy=2;
          if(name!=='leaves')texture.wrapT=T.RepeatWrapping;
          pending.ready=true;
        },undefined,()=>{pending.ready=false;});
      }
      this.entry=entry;
      entry.refs++;
    }
    this.map.value=visible && !battery && this.entry?.ready?this.entry.texture:null;
    this.strength.value=this.map.value?1:0;
  }
  bind(shader:T.WebGLProgramParametersWithUniforms){
    shader.uniforms.fittingMap=this.map;
    shader.uniforms.fittingStrength=this.strength;
    shader.fragmentShader='uniform sampler2D fittingMap;\nuniform float fittingStrength;\n'+shader.fragmentShader;
  }
  dispose(){
    this.dead=true;
    if(this.entry && --this.entry.refs===0){
      live.delete(this.name);
      this.entry.texture?.dispose();
    }
    this.entry=undefined;
    this.map.value=null;
    this.strength.value=0;
  }
}
