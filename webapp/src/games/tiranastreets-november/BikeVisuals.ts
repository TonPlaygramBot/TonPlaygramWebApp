import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {bikeFor} from './shared/bikeCatalog.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {alignVehicle} from '../tirana-east/terrainTransforms';
import {disposeWeaponResources} from './weaponModelResources';
import {prepareModelWheels,collectRollingWheels,rollWheels,type RollingWheel} from './rollingWheels';
type Rider={id:string;x:number;z:number;heading:number;speed?:number;driver?:string|null;bikeType?:string;model?:string;motion?:string;forceVehicle?:string};
const DETAIL = new Set(['city-bicycle','street-motorcycle']);
const SCOOTER='city-scooter',SCOOTER_MOBILE=SCOOTER+'-mobile',SCOOTER_DETAIL=SCOOTER+'-detail';
const replacements=new Set([SCOOTER_MOBILE,SCOOTER_DETAIL]);
const SCOOTER_DETAIL_CAP=4; // A nearby high-detail mesh, not a fleet-wide replacement.
const SCOOTER_NEAR=34,SCOOTER_KEEP=40;
// The detailed scooter is an authored replacement with precisely the original
// metre envelope and two existing wheel centers. Invalid assets fail over to
// the original instead of displaying a wrong scale or wheel rig.
function validScooterDetail(scene:T.Group,rigs:RollingWheel[]){
 scene.updateMatrixWorld(true);
 const actual=rigs.map(r=>r.pivot.getWorldPosition(new T.Vector3())).sort((a,b)=>a.z-b.z);
 const box=new T.Box3().setFromObject(scene,true),eps=.001;
 return actual.every((p,i)=>Math.abs(p.x)<eps&&Math.abs(p.y-.29)<eps&&Math.abs(p.z-(i===0?-.66:.66))<eps)&&
  rigs.every(r=>Math.abs(r.radius-.32)<eps&&r.axis.distanceTo(new T.Vector3(1,0,0))<eps)&&
  box.min.distanceTo(new T.Vector3(-.472,-.03,-.98))<eps&&
  box.max.distanceTo(new T.Vector3(.472,1.302,.98))<eps;
}
/** Subtle repeatable micrograin for the original nearby scooter upholstery.
 * The GLB has no UVs or images. Add one linear normal map and UV attribute
 * only to the verified body-leather mesh; leave positions and wheel rig intact. */
function prepareScooterUpholstery(root:T.Group){
 let applied=0;
 root.traverse(o=>{
  if(!(o instanceof T.Mesh)||o.name!=='body-leather'||Array.isArray(o.material))return;
  const material=o.material,geometry=o.geometry,p=geometry.getAttribute('position');
  if(!(material instanceof T.MeshStandardMaterial)||material.name!=='Charcoal vinyl seat'||
      material.normalMap||!p||p.count!==288||geometry.getAttribute('uv'))return;
  const uv=new Float32Array(p.count*2),tile=.064;
  for(let i=0;i<p.count;i++){uv[2*i]=p.getX(i)/tile;uv[2*i+1]=(p.getZ(i)+.35*p.getY(i))/tile;}
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
  const n=128,mask=n-1,heights=new Float32Array(n*n),pixels=new Uint8Array(n*n*4);
  let seed=0x53656174;
  for(let i=0;i<heights.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;heights[i]=seed/4294967296;}
  function h(x:number,y:number){return heights[((y&mask)*n+(x&mask))];}
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   // Periodic central differences with peripheral samples avoid hard specks.
   const dx=(h(x+1,y)-h(x-1,y))*.35+
     (h(x+1,y+1)+h(x+1,y-1)-h(x-1,y+1)-h(x-1,y-1))*.15;
   const dy=(h(x,y+1)-h(x,y-1))*.35+
     (h(x+1,y+1)+h(x-1,y+1)-h(x+1,y-1)-h(x-1,y-1))*.15;
   const inv=1/Math.hypot(dx,dy,1),i=4*(y*n+x);
   pixels[i]=Math.round(127.5*(1-dx*inv));
   pixels[i+1]=Math.round(127.5*(1-dy*inv));
   pixels[i+2]=Math.round(127.5*(1+inv));pixels[i+3]=255;
  }
  const normal=new T.DataTexture(pixels,n,n,T.RGBAFormat);
  normal.name='TPG scooter upholstery micrograin';
  normal.colorSpace=T.NoColorSpace;normal.wrapS=normal.wrapT=T.RepeatWrapping;
  normal.magFilter=T.LinearFilter;normal.minFilter=T.LinearMipmapLinearFilter;
  normal.generateMipmaps=true;normal.anisotropy=4;normal.needsUpdate=true;
  material.normalMap=normal;material.normalScale.set(.32,.32);material.needsUpdate=true;
  applied++;
 });
 return applied;
}
// The original detailed civilian motorcycle already has dedicated front and
// tail lenses. Use one shared bounded luminous variant for occupied/traffic
// bikes only; never touch its separate amber indicators or the mixed
// headlamp/plate mesh in the cheaper original/battery model.
const MOTORCYCLE_DETAIL='street-motorcycle-detail';
type MotorcycleLamp={name:string;original:T.MeshStandardMaterial;lit:T.MeshStandardMaterial;strength:number};
function prepareMotorcycleLamps(root:T.Group){
 const meshes:T.Mesh[]=[];
 root.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o);});
 const targets=[
  {name:'Tirana_Mobility_CC0_lamp',material:'lamp',vertices:130,indices:372,color:[.9,.95,1],strength:.85},
  {name:'Tirana_Mobility_CC0_tail',material:'tail',vertices:384,indices:564,color:[.58,.015,.008],strength:.55}
 ];
 const lamps:MotorcycleLamp[]=[];
 for(const target of targets){
  const matches=meshes.filter(m=>m.name===target.name);
  if(matches.length!==1){for(const lamp of lamps)lamp.lit.dispose();return undefined;}
  const mesh=matches[0],m=mesh.material,g=mesh.geometry;
  if(!(m instanceof T.MeshStandardMaterial)||m.name!==target.material||
     g.getAttribute('position')?.count!==target.vertices||g.index?.count!==target.indices||
     Object.values(m).some(v=>v instanceof T.Texture)||m.transparent||m.opacity!==1||
     m.blending!==T.NormalBlending||m.alphaTest!==0||m.metalness!==0||m.emissiveIntensity!==1||
     Math.abs(m.roughness-.32)>1e-5||m.emissive.r!==0||m.emissive.g!==0||m.emissive.b!==0||
     [m.color.r,m.color.g,m.color.b].some((v,i)=>Math.abs(v-target.color[i])>1e-5)||
     meshes.filter(o=>Array.isArray(o.material)?o.material.includes(m):o.material===m).length!==1){
   for(const lamp of lamps)lamp.lit.dispose();return undefined;
  }
  lamps.push({name:target.name,original:m,lit:m.clone(),strength:target.strength});
 }
 return lamps;
}
function updateMotorcycleLampLevel(lamps:MotorcycleLamp[],level:number){
 for(const lamp of lamps)lamp.lit.emissive.copy(lamp.original.color).multiplyScalar(lamp.strength*level);
}
function applyMotorcycleLampMaterials(root:T.Group,lamps:MotorcycleLamp[],active:boolean){
 if(root.userData.motorcycleLampsActive===active)return;
 // A new clone already starts with the original unlit material.
 if(active||root.userData.motorcycleLampsActive===true)
  root.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   for(const lamp of lamps)if(o.name===lamp.name&&(o.material===lamp.original||o.material===lamp.lit))
    o.material=active?lamp.lit:lamp.original;
  });
 root.userData.motorcycleLampsActive=active;
}

/** Shared wheel geometry with a lightweight fallback for battery mode. */
export class BikeVisuals{
 readonly group=new T.Group();readonly errors=new Map<string,string>();
 private sources=new Map<string,T.Group>();private actors=new Map<string,T.Group>();
 private wheels=new Map<string,RollingWheel[]>();
 private pending=new Set<string>();private dead=false;
 private motorcycleLamps?:MotorcycleLamp[];
 private motorcycleLampLevel=0;
 setLampNight(night:number){
  const level=T.MathUtils.smoothstep(Number.isFinite(night)?night:0,.18,.80);
  if(level===this.motorcycleLampLevel)return;
  this.motorcycleLampLevel=level;
  if(this.motorcycleLamps)updateMotorcycleLampLevel(this.motorcycleLamps,level);
 }
 constructor(){this.group.name='Tirana:five-bicycle-and-motorcycle-types';}
 has(id:string){return this.actors.has(id);}
 getRoot(id:string){return this.actors.get(id);}
 owns(a:Rider){return !!bikeFor(a);}
 private async load(id:string,url:string,authored=false){
  this.pending.add(id);
  try{const {scene}=await new GLTFLoader().loadAsync(url);if(this.dead){disposeWeaponResources([scene]);return;}
   if (authored) {
    const rigs=collectRollingWheels(scene);
    if (rigs.length!==2 || (replacements.has(id)&&!validScooterDetail(scene,rigs))) {
     disposeWeaponResources([scene]);throw Error('Detailed mobility model needs two wheel pivots');
    }
   } else prepareModelWheels(scene,id);
   // The scooter and motorcycle exports place their axle below the tire
   // radius. Raise the complete model so the rubber does not enter the road.
   scene.userData.groundOffset=Math.max(0,-new T.Box3().setFromObject(scene).min.y);
   scene.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true;}});
   if(id===SCOOTER_DETAIL)prepareScooterUpholstery(scene);
   if(id===MOTORCYCLE_DETAIL){
    this.motorcycleLamps=prepareMotorcycleLamps(scene);
    if(this.motorcycleLamps)updateMotorcycleLampLevel(this.motorcycleLamps,this.motorcycleLampLevel);
   }
   this.sources.set(id,scene);
  }catch(e){if(!this.dead)this.errors.set(id,String(e));}finally{this.pending.delete(id);}
 }
 update(entries:readonly Rider[],viewer:{x:number;z:number},dt:number,battery=false,scooterRiderReady=false,traffic:readonly Rider[]=[]){
  if(this.dead)return;
  const selected=entries.filter(e=>bikeFor(e)&&Math.hypot(e.x-viewer.x,e.z-viewer.z)<(battery?110:190))
   .sort((a,b)=>Math.hypot(a.x-viewer.x,a.z-viewer.z)-Math.hypot(b.x-viewer.x,b.z-viewer.z)).slice(0,battery?20:48);
  const detailedScooters=new Set(battery||!scooterRiderReady?[]:selected.filter(e=>bikeFor(e)?.id===SCOOTER&&
   Math.hypot(e.x-viewer.x,e.z-viewer.z)<(this.actors.get(e.id)?.userData.bikeAsset===SCOOTER_DETAIL?SCOOTER_KEEP:SCOOTER_NEAR))
   .slice(0,SCOOTER_DETAIL_CAP).map(e=>e.id));
  const keep=new Set(selected.map(e=>e.id));for(const [id,root]of this.actors)if(!keep.has(id)){root.removeFromParent();this.actors.delete(id);this.wheels.delete(id);}
  for(const e of selected){
   const asset=bikeFor(e)!,detail=asset.id+'-detail';
   const wantDetail=DETAIL.has(asset.id)&&!battery;
   let key=wantDetail&&!this.errors.has(detail)?detail:asset.id;
   if(asset.id===SCOOTER&&scooterRiderReady&&!this.errors.has(SCOOTER_MOBILE)){
    // The replacement's mobile geometry is cheaper than the original.
    // Load it first; the high model shares its exact rider contacts.
    key=SCOOTER_MOBILE;
    if(detailedScooters.has(e.id)&&!this.errors.has(SCOOTER_DETAIL)){
     if(this.sources.has(SCOOTER_DETAIL))key=SCOOTER_DETAIL;
     else if(this.sources.has(SCOOTER_MOBILE)&&this.pending.size<2&&!this.pending.has(SCOOTER_DETAIL))
       void this.load(SCOOTER_DETAIL,asset.url.replace(/\.glb$/,'-detail.glb'),true);
    }
   }
   const source=this.sources.get(key);
   if(!source){
    if(this.pending.size<2&&!this.pending.has(key)&&!this.errors.has(key))
      void this.load(key,key===SCOOTER_MOBILE?asset.url.replace(/\.glb$/,'-mobile.glb'):
        key===detail?asset.url.replace(/\.glb$/,'-detail.glb'):asset.url,key===detail||key===SCOOTER_MOBILE);
    // A model which has already rendered (e.g. original fallback while the
    // verified rider loads) stays visible and moving until the new source is ready.
    const previousActor=asset.id===SCOOTER?this.actors.get(e.id):undefined;
    if(!previousActor)continue;
    key=previousActor.userData.bikeAsset;
   }
   const readySource=this.sources.get(key);
   if(!readySource)continue;
   let root=this.actors.get(e.id);
   const switching=root&&root.userData.bikeAsset!==key;
   const previous=asset.id===SCOOTER&&switching&&root&&
    (root.userData.bikeAsset===SCOOTER||replacements.has(root.userData.bikeAsset))?{
     position:root.position.clone(),placed:root.userData.placed,
     angles:this.wheels.get(e.id)?.map(w=>w.angle)??[]
   }:undefined;
   if(switching&&root){root.removeFromParent();this.actors.delete(e.id);this.wheels.delete(e.id);root=undefined;}
   if(!root){
    root=readySource.clone(true);root.name=`bike-${e.id}`;root.userData.placed=false;root.userData.bikeAsset=key;
    this.actors.set(e.id,root);const rigs=collectRollingWheels(root);this.wheels.set(e.id,rigs);this.group.add(root);
    if(previous){
      root.position.copy(previous.position);root.userData.placed=previous.placed;
      rigs.forEach((w,i)=>{w.angle=previous.angles[i]??0;w.pivot.quaternion.setFromAxisAngle(w.axis,w.angle).multiply(w.rest);});
    }
   }
   if(key===MOTORCYCLE_DETAIL&&this.motorcycleLamps)
    applyMotorcycleLampMaterials(root,this.motorcycleLamps,this.motorcycleLampLevel>0&&(!!e.driver||traffic.includes(e)));
   // NPC snapshots can retain a speed hint while stopped. Actual displacement
   // also gives the right direction when reversing, instead of spinning in place.
   const speed=root.userData.placed&&dt>0?((e.x-root.position.x)*-Math.sin(e.heading)+(e.z-root.position.z)*-Math.cos(e.heading))/dt:0;
   root.position.set(e.x,groundHeight(e.x,e.z)+.03+(readySource.userData.groundOffset||0),e.z);root.rotation.set(0,e.heading+Math.PI,0);alignVehicle(root,e.heading+Math.PI);root.userData.placed=true;

   if(Math.abs(speed)<80)rollWheels(this.wheels.get(e.id)!,speed,dt);
  }
 }
 dispose(){this.dead=true;this.group.removeFromParent();this.actors.clear();this.wheels.clear();if(this.motorcycleLamps)for(const lamp of this.motorcycleLamps)lamp.lit.dispose();this.motorcycleLamps=undefined;disposeWeaponResources([...this.sources.values()]);this.sources.clear();}
}
