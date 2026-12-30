import {liftBounds} from './reliefBounds';
import * as T from 'three';
import {PuddleSpray} from './PuddleSpray';
import {PuddleFrontages} from './PuddleFrontages';
import {installPoolWater} from './careerWater';
import type {DrainPool} from '../tirana-neighbourhood/StreetCovers';
import {ROAD_LEVEL} from '../tirana-neighbourhood/sidewalkLevels';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {cityAltitude} from '../tirana-east/cityTerrain.mjs';
import {urbanDistance} from '../tirana-east/terrainCore.mjs';
import {wetStreetPresentation} from './wetStreetPresentation.mjs';
type Depression={x:number;z:number;yaw:number;size:number};
type Pool=Depression|DrainPool;
const distance=(p:{x:number;z:number},v:{x:number;z:number})=>(p.x-v.x)**2+(p.z-v.z)**2;

// CityRelief lifts each vertex relative to the observer, including the
// droplets. Cache conservative vertical bounds on sector changes. Linear
// interpolation inside a DEM triangle cannot exceed its corner elevations.
class WaterView {
 readonly rows=new Uint16Array(180);
 private readonly transforms=new Float32Array(180*16);
 private readonly bounds=new Float32Array(180*2);
 private readonly frustum=new T.Frustum();
 private readonly clip=new T.Matrix4();
 private readonly previous=new T.Matrix4();
 private readonly sphere=new T.Sphere();
 private readonly box=new T.Box3();
 private readonly eye=new T.Vector3();
 private projected=false;
 sprayCount=0;

 stage(i:number,m:T.Matrix4,radius:number){
  m.toArray(this.transforms,i*16);
  const x=m.elements[12],z=m.elements[14];
  this.box.min.set(x-radius,0,z-radius);
  this.box.max.set(x+radius,0,z+radius);
  liftBounds(this.box);
  const lo=this.box.min.y,hi=this.box.max.y;
  this.bounds[i*2]=m.elements[13]+(lo+hi)*.5;
  // Include the full disc before the irregular edge mask, the spray's
  // maximum 6.6 cm lift, raster point size and float roundoff.
  this.bounds[i*2+1]=Math.hypot(radius,(hi-lo)*.5)+.2;
 }

 pack(camera:T.Camera|undefined,mesh:T.InstancedMesh,total:number,battery:boolean,refresh:boolean){
  let datum=0;
  if(camera){
   camera.updateWorldMatrix(true,false);
   this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   if(!refresh&&this.projected&&this.clip.equals(this.previous))return false;
   this.previous.copy(this.clip);
   this.frustum.setFromProjectionMatrix(this.clip);
   this.eye.setFromMatrixPosition(camera.matrixWorld);
   datum=cityAltitude(this.eye.x,this.eye.z);
  }else if(!refresh&&!this.projected)return false;
  this.projected=!!camera;
  // Previously hidden slots cannot alias a row in a newly streamed batch.
  if(refresh)this.rows.fill(0xffff);
  let count=0,changed=refresh;
  const src=this.transforms,dst=mesh.instanceMatrix.array;
  this.sprayCount=0;
  const reach=(battery?9:15)+.02;
  for(let i=0;i<total;i++){
   const j=i*16;
   if(camera){
    this.sphere.center.set(src[j+12],this.bounds[i*2]-datum,src[j+14]);
    this.sphere.radius=this.bounds[i*2+1];
    if(!this.frustum.intersectsSphere(this.sphere))continue;
   }
   // Preserve the shader's original local (pre-relief) range and nearest
   // source budget. A culled row must not promote a distant impact site.
   if(i<(battery?16:48)&&(!camera||
     (src[j+12]-this.eye.x)**2+(src[j+13]-this.eye.y)**2+(src[j+14]-this.eye.z)**2<reach*reach))
     this.sprayCount=count+1;
   if(this.rows[count]!==i){
    this.rows[count]=i;
    for(let k=0;k<16;k++)dst[count*16+k]=src[j+k];
    changed=true;
   }
   count++;
  }
  changed ||= count!==mesh.count;
  mesh.count=count;
  if(changed&&count){
   mesh.instanceMatrix.clearUpdateRanges();
   mesh.instanceMatrix.addUpdateRange(0,count*16);
   mesh.instanceMatrix.needsUpdate=true;
  }
  return changed;
 }
}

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
 private view?:WaterView;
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
    this.view=new WaterView();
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
  appearance=wetStreetPresentation(rain,wetness),camera?:T.Camera){
  this.water.value=appearance.pooled;this.time.value=seconds;
  if(this.fill){
    this.updateLocal(seconds,viewer,rain,battery,appearance.puddleRoughness,camera);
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
 private updateLocal(seconds:number,viewer:{x:number;z:number},rain:number,battery:boolean,roughness:number,camera?:T.Camera){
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
  const view=this.view!;
  const refresh=changed||this.hasRoadWater!==normal||this.battery!==battery||seconds<this.refresh||
     this.refresh===-Infinity||distance(this.viewer,viewer)>(battery?16:36);
  if(refresh){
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
    this.selected.forEach((p,i)=>{
      const drain='amount' in p,size=drain?1.06:p.size;
      this.dummy.position.set(p.x,ROAD_LEVEL+(drain?.014:.004),p.z);
      this.dummy.rotation.set(0,p.yaw,0);
      this.dummy.scale.set(size,1,size*1.75);
      this.dummy.updateMatrix();view.stage(i,this.dummy.matrix,size*1.75);
    });
    this.frontages!.update(viewer,this.selected,battery);
  }
  if(view.pack(camera,this.mesh,this.selected.length,battery,refresh))this.frontages!.pack(view.rows,this.mesh.count);
  if(!this.mesh.count)this.group.visible=false;
  const extent=Math.fround(Math.sqrt(this.water.value)),fill=this.fill!;
  let dirty=false;
  for(let i=0;i<this.mesh.count;i++){
    const p=this.selected[view.rows[i]];
    const radius='amount' in p?Math.fround(Math.sqrt(p.amount)):extent;
    if(fill.getX(i)!==radius){fill.setX(i,radius);dirty=true;}
  }
  if(dirty){
    // More than one update can precede a draw. Keep the largest pending
    // prefix if the camera briefly hides a row whose fill just changed.
    const pending=fill.updateRanges[0];
    if(pending)pending.count=Math.max(pending.count,this.mesh.count);
    else fill.addUpdateRange(0,this.mesh.count);
    fill.needsUpdate=true;
  }
  this.material.roughness=roughness;
  this.spray!.update(battery,view.sprayCount);
 }
 dispose(){this.spray?.dispose();this.drainage=undefined;this.mesh.dispose();this.geometry.dispose();this.material.dispose();this.group.removeFromParent();this.group.clear();}
}
