import * as T from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {cloudMap, skyFragment} from '../tirana-environment/skyDome';
import {matchAcesHorizonFog} from '../tirana-environment/horizonFog';
import {shadowAnchor} from '../tirana-environment/shadowAnchor';
import type {Quality} from './RacePresentation';

export type RaceWeather = 'dry' | 'rain' | 'night';
const weather = {
  dry: {top:0x538dbe, horizon:0xbacddd, cloud:.32, bounce:0x555351},
  rain: {top:0x657889, horizon:0x939fa6, cloud:.91, bounce:0x373e42},
  night: {top:0x081023, horizon:0x27364a, cloud:.26, bounce:0x191921}
};
const sunOffset = new T.Vector3(14,25,12);

// Three filters both the showroom and outdoor captures into RGBA16F targets.
// Some mobile contexts can sample these textures but cannot draw into them.
function canFilter(renderer:T.WebGLRenderer) {
  return renderer.extensions?.has('EXT_color_buffer_float') ||
    renderer.extensions?.has('EXT_color_buffer_half_float');
}

export function garageProbe(renderer:T.WebGLRenderer) {
  if(!canFilter(renderer))return;
  const target=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
  const xr=renderer.xr.enabled,clear=renderer.autoClear,tone=renderer.toneMapping;
  const room=new RoomEnvironment();
  let filter:T.PMREMGenerator|undefined;
  try{
    filter=new T.PMREMGenerator(renderer);
    return filter.fromScene(room,.04);
  }catch(error){
    console.warn('Garage reflections unavailable',error);
  }finally{
    renderer.setRenderTarget(target,face,level);
    renderer.xr.enabled=xr;
    renderer.autoClear=clear;
    renderer.toneMapping=tone;
    room.dispose();
    filter?.dispose();
  }
}

// Keep the dome behind the skyline, including the distant Dajti silhouettes
// that render without depth writes. Camera translation never moves the clouds.
function skyMaterial(capture:boolean) {
  return new T.ShaderMaterial({
    side:T.BackSide, depthTest:false, depthWrite:false, toneMapped:!capture,
    uniforms:{
      top:{value:new T.Color()}, horizon:{value:new T.Color()}, cloud:{value:0},
      night:{value:0}, twilight:{value:0}, time:{value:0}, economy:{value:false},
      sunDirection:{value:new T.Vector3()}, densityMap:{value:null},
      ground:{value:new T.Color()}
    },
    vertexShader:`varying vec3 ray;
    void main() {
      ray = position;
      vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position,1.);
      gl_Position = clip.xyww;
    }`,
    // Lower hemisphere only appears in the reflection probe, so car panels
    // facing the asphalt pick up dark bounce instead of the bright horizon.
    fragmentShader:capture ? 'uniform vec3 ground;\n'+skyFragment.replace(
      'gl_FragColor=vec4(color,1.);',
      'gl_FragColor=vec4(mix(ground,color,smoothstep(-.09,.13,d.y)),1.);'
    ) : skyFragment
  });
}

/** One sky draw. A small, filtered capture of that same sky is shared by
 * every reflective surface. Performance mode retains the visible sky alone. */
export class RaceSky {
  readonly dome = new T.Mesh(new T.SphereGeometry(1,24,12),skyMaterial(false));
  private readonly clouds = cloudMap();
  private probe?:T.WebGLRenderTarget;
  private profile?:RaceWeather;
  private weather:RaceWeather='dry';
  private quality:Quality='auto';
  constructor(){
    this.dome.name='Tirana Racing · outdoor sky';
    this.dome.frustumCulled=false;
    this.dome.renderOrder=-1000;
  }
  enter(scene:T.Scene,renderer:T.WebGLRenderer,mode:RaceWeather,quality:Quality=this.quality){
    this.weather=mode;
    const u=this.dome.material.uniforms,p=weather[mode];
    u.top.value.set(p.top);
    u.horizon.value.set(p.horizon);
    u.ground.value.set(p.bounce);
    u.night.value=Number(mode==='night');
    u.cloud.value=p.cloud;
    u.time.value=0;
    u.densityMap.value=this.clouds;
    // The shared atmospheric shader puts the moon opposite the sun.
    u.sunDirection.value.copy(sunOffset).normalize().multiplyScalar(mode==='night'?-1:1);
    if(scene.fog)matchAcesHorizonFog(scene.fog.color,u.horizon.value,renderer.toneMapping,renderer.toneMappingExposure);
    scene.add(this.dome);
    this.setQuality(scene,renderer,quality);
  }
  setQuality(scene:T.Scene,renderer:T.WebGLRenderer,quality:Quality){
    this.quality=quality;
    const active=this.dome.parent===scene;
    if(quality==='performance'||!canFilter(renderer)){
      this.reset(scene);
      if(active)scene.environment=null;
      return;
    }
    if(!active)return;
    if(this.weather!==this.profile){
      this.reset(scene);
      this.profile=this.weather;
      try { this.probe=this.bake(renderer); }
      catch(error){ console.warn('Racing sky reflections unavailable',error); }
    }
    scene.environment=this.probe?.texture??null;
  }
  private bake(renderer:T.WebGLRenderer) {
    const capture=new T.Scene();
    const sky=skyMaterial(true);
    // Re-enabling quality mid-race must not rewind the visible cloud clock
    // or capture the previous race's battery-saving cloud layer.
    sky.uniforms={...this.dome.material.uniforms,time:{value:0},economy:{value:false}};
    capture.add(new T.Mesh(this.dome.geometry,sky));
    const cube=new T.WebGLCubeRenderTarget(64,{type:T.HalfFloatType,depthBuffer:false});
    const camera=new T.CubeCamera(.1,5,cube);
    const old=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    const xr=renderer.xr.enabled;
    let filter:T.PMREMGenerator|undefined;
    try {
      filter=new T.PMREMGenerator(renderer);
      camera.update(renderer,capture);
      return filter.fromCubemap(cube.texture);
    } finally {
      renderer.setRenderTarget(old,face,level);
      renderer.xr.enabled=xr;
      filter?.dispose();
      cube.dispose();
      sky.dispose();
    }
  }
  update(seconds:number,economy:boolean,reducedMotion:boolean){
    const u=this.dome.material.uniforms;
    u.economy.value=economy;
    if(!reducedMotion)u.time.value=seconds;
  }
  reset(scene:T.Scene){
    if(scene.environment===this.probe?.texture)scene.environment=null;
    this.probe?.dispose();
    this.probe=undefined;
    this.profile=undefined;
  }
  restore(scene:T.Scene,renderer:T.WebGLRenderer,quality:Quality=this.quality){
    if(this.dome.parent===scene)this.enter(scene,renderer,this.weather,quality);
  }
  dispose(scene:T.Scene){
    this.dome.removeFromParent();
    this.reset(scene);
    this.clouds.dispose();
    this.dome.geometry.dispose();
    this.dome.material.dispose();
  }
}

export function setShadowQuality(light:T.DirectionalLight, quality:Quality, limit:number) {
  const size=Math.min(quality==='high'?2048:1024,limit||1024);
  const shadow=light.shadow;
  if(shadow.mapSize.x!==size || quality==='performance'){
    shadow.map?.dispose();
    shadow.map=null;
    shadow.mapSize.set(size,size);
  }
  shadow.normalBias=shadow.camera.right<4 ? .006 : size>1024 ? .0175 : .035;
}

// Quantization in the two light-space axes keeps fine shadows from crawling
// across asphalt when the chase camera follows a kart at low speed.
export function trackRaceSun(light:T.DirectionalLight,x:number,y:number,z:number){
  const shadow=light.shadow;
  const p=shadowAnchor({x,y,z},sunOffset,shadow.camera.right-shadow.camera.left,shadow.mapSize.x);
  light.target.position.copy(p);
  light.position.copy(p).add(sunOffset);
}
