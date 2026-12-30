import * as T from 'three';
import type {careerClimate} from './careerClimate.mjs';

type Weather=ReturnType<typeof careerClimate>;

import {radianceGLSL} from './skyRelief.mjs';
export const careerDomeGLSL=radianceGLSL+`
  uniform vec2 strikeDirection;
  uniform float flash;
  float fork(vec2 p,float seed){
    float axis=p.x+sin(p.y*34.+seed)*.011+sin(p.y*132.+seed)*.003+
      sin(p.y*287.)*.0013+.14*p.y;
    return exp(-abs(axis)*720.)+.13*exp(-abs(axis)*70.);
  }
  vec3 careerSky(vec3 color,vec3 d,vec3 sun){
    color*=mix(1.,skyRelief(d,sun),.73);
    if(flash>.001 && d.y>0.){
      vec2 p=vec2(dot(d.xz,vec2(-strikeDirection.y,strikeDirection.x)),d.y);
      float skySide=smoothstep(.69,.95,dot(d.xz,strikeDirection));
      float bolt=0.;
      if(skySide>0. && abs(p.x)<.23){
        bolt=fork(p,0.)+.65*fork(vec2(p.x+(p.y-.18)*.46,p.y),0.)*(1.-smoothstep(.13,.18,p.y));
        bolt*=1.-smoothstep(.25,.36,p.y);
      }
      color+=vec3(.64,.77,1.)*flash*skySide*(.20+bolt*1.8)*smoothstep(.01,.072,d.y);
    }
    return color;
  }
`;

// Load only after entering Career. Preserve one sampler and shader variant
// through transitions, graphics changes, offline use and cancellation.
export class CareerSky {
  private map=new T.DataTexture(new Uint8Array([128,128,128,128]),1,1,T.RGBAFormat);
  private pending=new AbortController();
  private loadedAt?:number;
  private startTime?:number;
  readonly uniforms={
    skyRadiance:{value:this.map},skyMix:{value:new T.Vector4(1,0,0,0)},skyWeight:{value:0},
    paneRain:{value:0},flash:{value:0},strikeDirection:{value:new T.Vector2()}
  };
  constructor(){
    this.map.wrapS=T.RepeatWrapping;
    this.map.minFilter=this.map.magFilter=T.LinearFilter;
    this.map.name='Tirana · HDR sky radiance';
    this.map.needsUpdate=true;
  }
  private async load(){
    try{
      const url=new URL('./careerSkies.bin',import.meta.url);
      const response=await fetch(url,{signal:this.pending.signal});
      if(!response.ok)return;
      const bytes=new Uint8Array(await response.arrayBuffer());
      if(this.pending.signal.aborted || bytes.length!==256*64*4)return;
      // Three textures have immutable storage after upload. Swap the
      // texture, retaining the uniform shared by all existing consumers.
      const full=new T.DataTexture(bytes,256,64,T.RGBAFormat);
      full.name=this.map.name;full.wrapS=T.RepeatWrapping;
      full.magFilter=T.LinearFilter;full.minFilter=T.LinearMipmapLinearFilter;
      full.generateMipmaps=true;full.needsUpdate=true;
      this.map.dispose();this.uniforms.skyRadiance.value=this.map=full;
    }catch{ /* Built-in clouds stay active on offline or cancelled loads. */ }
  }
  update(p:Weather,seconds:number){
    if(this.startTime===undefined){
      this.startTime=seconds;
      if(typeof window!=='undefined')void this.load();
    }
    const u=this.uniforms;
    if(this.map.image.width>1){
      this.loadedAt??=seconds;
      u.skyWeight.value=T.MathUtils.smoothstep(seconds-this.loadedAt,0,2);
    }
    u.skyMix.value.fromArray(p.weights);
    u.paneRain.value=p.rain;
    u.flash.value=p.flash;
    u.strikeDirection.value.set(Math.cos(p.bearing),Math.sin(p.bearing));
  }
  dispose(){this.pending.abort();this.map.dispose();}
}
