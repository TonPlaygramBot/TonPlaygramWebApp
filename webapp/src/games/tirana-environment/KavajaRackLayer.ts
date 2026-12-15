import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {fixtureBase,type PavingSource} from '../tirana-neighbourhood/raisedPaving';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import type {WORLD} from '../tiranastreets/shared/world.mjs';
import {publicRackRows} from './streetFixtureExclusions.mjs';
import {kavajaRackPlacements,rackFootprint,KAVAJA_RACK_SOURCE,type RackKind,type RackSite} from './kavajaRacks.mjs';

export const KAVAJA_BICYCLE_ASSET='/assets/tirana-streets/city-realism/kavaja-bike-parking.gltf';
const models={stands:'stand',wall_loops:'wheel_loop'} as const;
const capacity=64;
type Point={x:number;z:number};
export class KavajaRackLayer{
 readonly group=new T.Group();
 readonly sites:RackSite[];
 private loader=new GLTFLoader();
 private batches=new Map<RackKind,T.InstancedMesh>();
 private state:'idle'|'loading'|'ready'|'failed'='idle';
 private source?:T.Group;
 private last=-Infinity;
 private hidden=false;
 private dummy=new T.Object3D();
 private readonly paving?:PavingSource;
 constructor(world:typeof WORLD,trees:readonly Point[],options:StreetDetailOptions & {paving?:PavingSource}={}){
  this.paving=options.paving;
  this.group.name='Tirana:mapped bicycle parking';
  const excluded=options.track?ribbonExclusion(options.track):undefined;
  this.sites=kavajaRackPlacements(world,trees,excluded);
  // Citywide admission is compiled offline. A session can add source
  // trees and a track, so recheck these two mutable exclusions here.
  for(const row of publicRackRows){
   const site=rackFootprint(row);
   if(excluded?.(site.x,site.z,site.radius+.3))continue;
   if(trees.some(t=>Math.abs(t.x-site.x)<site.radius+.55&&Math.abs(t.z-site.z)<site.radius+.55&&
       Math.hypot(t.x-site.x,t.z-site.z)<site.radius+.55))continue;
   this.sites.push(site);
  }
  this.group.userData={source:KAVAJA_RACK_SOURCE,sites:this.sites.length,accuracy:'Mapped points/type/capacity; original representative rack shape and azimuth, no site photographs.'};
 }
 private release(root:T.Group){
  const geometry=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
  root.traverse(o=>{if(o instanceof T.Mesh){geometry.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});
  geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
 }
 private async mount(){
  this.state='loading';
  let source:T.Group|undefined;
  try{
   const {scene}=await this.loader.loadAsync(KAVAJA_BICYCLE_ASSET);
   source=scene;
   if(this.hidden){this.release(source);return;}
   for(const kind of Object.keys(models) as RackKind[]){
    const m=source.getObjectByName(models[kind]);
    if(!(m instanceof T.Mesh)||Array.isArray(m.material))throw Error('Missing original Kavaja rack piece');
   }
   this.source=source;
   for(const kind of Object.keys(models) as RackKind[]){
    const m=source.getObjectByName(models[kind]) as T.Mesh;
    const instance=new T.InstancedMesh(m.geometry,m.material,capacity);
    instance.name=kind;instance.count=0;instance.visible=false;instance.frustumCulled=false;
    instance.receiveShadow=true;instance.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.batches.set(kind,instance);this.group.add(instance);
   }
   this.state='ready';this.last=-Infinity;
  }catch{
   if(source)this.release(source);
   this.source=undefined;this.batches.forEach(m=>m.dispose());this.batches.clear();this.group.clear();this.state='failed';
  }
 }
 update(seconds:number,viewer?:Point,battery=false){
  if(this.hidden||!viewer||(seconds>=this.last&&seconds-this.last<.17))return;
  this.last=seconds;
  const range=battery?135:225;
  const distance2=(s:RackSite)=>(s.x-viewer.x)**2+(s.z-viewer.z)**2;
  const visible=this.sites.filter(s=>distance2(s)<range**2).sort((a,b)=>distance2(a)-distance2(b));
  if(!this.batches.size){if(visible.length&&this.state==='idle')void this.mount();return;}
  for(const batch of this.batches.values()){batch.count=0;batch.visible=false;batch.castShadow=!battery;}
  for(const s of visible){
   const batch=this.batches.get(s.kind)!;
   if(batch.count+s.count>capacity)continue;
   const c=Math.cos(s.yaw),f=Math.sin(s.yaw);
   for(let i=0;i<s.count;i++){
    const along=(i-(s.count-1)/2)*s.spacing,x=s.x+along*c,z=s.z-along*f;
    this.dummy.position.set(x,fixtureBase(this.paving,x,z,groundHeight(x,z)+(s.surface??.074)),z);this.dummy.rotation.y=s.yaw;
    this.dummy.updateMatrix();batch.setMatrixAt(batch.count++,this.dummy.matrix);
   }
  }
  for(const batch of this.batches.values()){batch.visible=batch.count>0;batch.instanceMatrix.needsUpdate=true;}
  this.group.userData.visibleRacks=[...this.batches.values()].reduce((count,x)=>count+x.count,0);
 }
 retire(){this.hidden=true;this.group.visible=false;}
 dispose(){
  this.retire();
  this.batches.forEach(m=>m.dispose());this.batches.clear();this.group.clear();this.group.removeFromParent();
  if(this.source){this.release(this.source);this.source=undefined;}
 }
}
