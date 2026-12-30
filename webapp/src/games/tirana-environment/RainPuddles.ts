import * as T from 'three';
import {PuddleSpray} from './PuddleSpray';
import {PuddleFrontages} from './PuddleFrontages';
import {installPoolWater} from './careerWater';
import type {DrainPool} from '../tirana-neighbourhood/StreetCovers';
import {ROAD_LEVEL} from '../tirana-neighbourhood/sidewalkLevels';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {urbanDistance} from '../tirana-east/terrainCore.mjs';
import {wetStreetPresentation} from './wetStreetPresentation.mjs';
type Depression={x:number;z:number;yaw:number;size:number};
type Pool=Depression|DrainPool;
const distance=(p:{x:number;z:number},v:{x:number;z:number})=>(p.x-v.x)**2+(p.z-v.z)**2;

/** Small depressions authored on mapped, non-elevated carriageways. A single
 * instanced PBR draw uses the scene environment and analytic rain ripples. */
export class RainPuddles {
 readonly group=new T.Group();
 private time={value:0};private water={value:0};
 private material=new T.MeshStandardMaterial({
  color:0x484848,metalness:0,roughness:.19,transparent:true,opacity:.52,
  depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
 });
 private geometry=new T.CircleGeometry(1,16).rotateX(-Math.PI/2);
 private mesh=new T.InstancedMesh(this.geometry,this.material,180);
 private near:ReturnType<typeof nearbyIndex<Depression>>;private viewer={x:Infinity,z:Infinity};private dummy=new T.Object3D();private battery?:boolean;
 drainage?:(seconds:number,rain:number)=>readonly DrainPool[];
 private frontages?:PuddleFrontages;
 private spray?:PuddleSpray;
 private fill?:T.InstancedBufferAttribute;
 private drops={value:0};
 private selected:Pool[]=[];
 private drainSites:readonly DrainPool[]=[];
 private hasRoadWater=false;
 private refresh=-Infinity;
 constructor(career=false){
  const sites:Depression[]=[];
  for(const [i,r] of WORLD.roads.entries()){
   const length=Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]);
   if(r.walk||r.bridge||r.tunnel||r.w<4||length<12)continue;
   if(career){
     const source=r as typeof r & {cycle?:boolean;surface?:string;covered?:string;tags?:Record<string,string>};
     const surface=source.tags?.surface??source.surface;
     if(source.cycle||source.covered||source.tags?.covered||source.tags?.highway==='construction'||
        surface && !['asphalt','concrete','concrete:plates','paved'].includes(surface))continue;
   }
   const dx=(r.b[0]-r.a[0])/length,dz=(r.b[1]-r.a[1])/length;
   for(let j=0;j<Math.min(12,Math.floor(length/18));j++){
    const t=(j+.45)/Math.max(1,Math.floor(length/18)),side=(i+j)%2?1:-1,offset=side*Math.max(0,r.w/2-1.2);
    const x=r.a[0]+dx*length*t-dz*offset,z=r.a[1]+dz*length*t+dx*offset;
    // Only world datum streets: do not float a flat decal on a bridge or hill.
    if(urbanDistance(x,z)>0)continue;
    sites.push({x,z,yaw:Math.atan2(dx,dz),size:.20+((i*7+j*13)%11)/23});
   }
  }
  this.group.visible=false;this.near=nearbyIndex(sites);this.mesh.count=0;this.mesh.frustumCulled=false;this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(this.mesh);this.group.name='Tirana:small-rain-puddles';
  if(career){
    this.fill=new T.InstancedBufferAttribute(new Float32Array(180),1).setUsage(T.DynamicDrawUsage);
    this.geometry.setAttribute('localFill',this.fill);
    this.frontages=new PuddleFrontages(this.geometry,180);
    this.spray=new PuddleSpray(this.mesh,this.fill,this.time,this.drops);
    this.group.add(this.spray.mesh);
    installPoolWater(this.material,this.time,this.drops);
    return;
  }
  this.material.onBeforeCompile=shader=>{
   shader.uniforms.puddleTime=this.time;shader.uniforms.puddleWater=this.water;
   shader.vertexShader='varying vec2 puddleUV;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\npuddleUV=uv*2.-1.;');
   shader.fragmentShader='varying vec2 puddleUV;uniform float puddleTime,puddleWater;\n'+shader.fragmentShader.replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
    float radius=length(puddleUV);
    float edge=.75+.07*sin(puddleUV.x*13.+puddleUV.y*6.)+.06*sin(puddleUV.y*17.);
    float extent=edge*sqrt(puddleWater);
    diffuseColor.a*=(1.-smoothstep(max(0.,extent-.24),extent,radius))*sqrt(puddleWater);
    if(diffuseColor.a<.015)discard;
   `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    float wave=sin(length(puddleUV+vec2(.23,-.17))*47.-puddleTime*9.)*.016*puddleWater;
    normal=normalize(normal+vec3(wave,0.,wave*.7));
    float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.8);
    diffuseColor.a*=mix(.27,1.,grazing);
   `);
  };
  this.material.customProgramCacheKey=()=> 'tirana-rain-film-v2';
 }
 update(seconds:number,viewer:{x:number;z:number},wetness:number,rain:number,battery=false,
  appearance=wetStreetPresentation(rain,wetness)){
  this.water.value=appearance.pooled;this.time.value=seconds;
  if(this.fill){
    this.updateLocal(seconds,viewer,rain,battery,appearance.puddleRoughness);
    return;
  }
  this.group.visible=this.water.value>.015;
  this.material.roughness=appearance.puddleRoughness;
  if(!this.group.visible)return;
  if(this.battery!==battery||Math.hypot(viewer.x-this.viewer.x,viewer.z-this.viewer.z)>20){
   this.viewer={x:viewer.x,z:viewer.z};this.battery=battery;const selected=this.near(viewer,battery?75:160,battery?60:180);this.mesh.count=selected.length;
   selected.forEach((p,i)=>{this.dummy.position.set(p.x,.094,p.z);this.dummy.rotation.set(0,p.yaw,0);this.dummy.scale.set(p.size,1,p.size*1.75);this.dummy.updateMatrix();this.mesh.setMatrixAt(i,this.dummy.matrix);});
   this.mesh.instanceMatrix.needsUpdate=true;
  }
 }
 private updateLocal(seconds:number,viewer:{x:number;z:number},rain:number,battery:boolean,roughness:number){
  this.drops.value=rain;
  const drains=this.drainage?.(seconds,rain)??[];
  const normal=this.water.value>.015;
  this.group.visible=normal||drains.length>0;
  if(!this.group.visible){
    this.mesh.count=0;
    this.refresh=-Infinity;
    this.spray!.update(battery);
    return;
  }

  // Reuse selected road sites across frames. Drains are owned by a streamed
  // street cell and may disappear without camera movement. Snapshot references
  // only, so the reservoir can update the amount without rebuilding transforms.
  const changed=drains.length!==this.drainSites.length || drains.some((p,i)=>p!==this.drainSites[i]);
  if(changed||this.hasRoadWater!==normal||this.battery!==battery||seconds<this.refresh||
     this.refresh===-Infinity||distance(this.viewer,viewer)>(battery?16:36)){
    this.refresh=seconds;
    this.viewer={x:viewer.x,z:viewer.z};
    this.battery=battery;this.drainSites=drains.slice();this.hasRoadWater=normal;
    const limit=battery?60:180;
    const sites:Depression[]=normal?this.near(viewer,battery?75:160,limit):[];
    // A flooded grate takes precedence over a generic low spot. Never place
    // a second reflecting plane through its rim or exceed the existing cap.
    this.selected=drains.length
      ? [...drains,...sites.filter(p=>drains.every(d=>distance(p,d)>5)).slice(0,Math.max(0,limit-drains.length))]
          .sort((a,b)=>distance(a,viewer)-distance(b,viewer)).slice(0,limit)
      : sites;
    this.mesh.count=this.selected.length;
    this.selected.forEach((p,i)=>{
      const drain='amount' in p,size=drain?1.06:p.size;
      this.dummy.position.set(p.x,ROAD_LEVEL+(drain?.014:.004),p.z);
      this.dummy.rotation.set(0,p.yaw,0);
      this.dummy.scale.set(size,1,size*1.75);
      this.dummy.updateMatrix();this.mesh.setMatrixAt(i,this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate=true;
    this.frontages!.update(viewer,this.selected,battery);
  }
  const extent=Math.sqrt(this.water.value),fill=this.fill!;
  let dirty=false;
  for(let i=0;i<this.selected.length;i++){
    const p=this.selected[i];
    const radius=Math.fround('amount' in p?Math.sqrt(p.amount):extent);
    if(fill.getX(i)!==radius){fill.setX(i,radius);dirty=true;}
  }
  if(dirty)fill.needsUpdate=true;
  this.material.roughness=roughness;
  this.spray!.update(battery);
 }
 dispose(){this.spray?.dispose();this.drainage=undefined;this.mesh.dispose();this.geometry.dispose();this.material.dispose();this.group.removeFromParent();this.group.clear();}
}
