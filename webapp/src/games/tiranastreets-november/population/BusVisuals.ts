import {TransitDisplay} from './TransitDisplay';
import {BusCabin,CabinModels} from './BusCabin';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {alignVehicle} from '../../tirana-east/terrainTransforms';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {State,Point} from '../shared/engine.mjs';
import {disposeWeaponResources,clearWeaponInstance} from '../weaponModelResources';
import {prepareBusWheels,collectRollingWheels,rollWheels,type RollingWheel} from '../rollingWheels';

type BusActor={
 root:T.Group;rear?:T.Object3D;display?:TransitDisplay;cabin?:BusCabin;
 doors:T.Object3D[];wheels:RollingWheel[];
};
const assets='/assets/tirana-streets/population/';
// The original authored transit panes are homogeneous 24% alpha glazing.
 // They should not cast a solid rectangle into the visible cabin. Keep every
 // opaque or mixed-material mesh in the original shadow pass.
 function isOriginalBusGlazing(material:T.Material){
  return material instanceof T.MeshStandardMaterial&&
   material.name==='Tinted transparent safety glazing'&&material.transparent&&
   material.blending===T.NormalBlending&&material.alphaTest===0&&
   Math.abs(material.opacity-.24)<1e-5&&!material.map&&!material.alphaMap&&
   Math.abs(material.color.r-.12)<1e-5&&Math.abs(material.color.g-.24)<1e-5&&
   Math.abs(material.color.b-.27)<1e-5;
 }
 function prepareBusShadows(root:T.Object3D){
  root.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   const slots=Array.isArray(o.material)?o.material:[o.material];
   o.receiveShadow=true;
   o.castShadow=!(slots.length&&slots.every(isOriginalBusGlazing));
  });
 }
// Bake only the eight rigid fasteners into their own wheel's local frame.
// The template owns the buffers. Each clone keeps its own axle and rear hinge.
function prepareTransitWheels(root:T.Group){
 prepareBusWheels(root);
 for(const {pivot} of collectRollingWheels(root)){
  const bolts=pivot.children.filter((o):o is T.Mesh=>o instanceof T.Mesh&&/^Wheel_bolt\d*$/.test(o.name));
  if(bolts.length!==8)continue;
  const first=bolts[0],material=first.material;
  if(Array.isArray(material)||material.transparent||bolts.some(o=>
   o.material!==material||o.children.length||!o.visible||o instanceof T.SkinnedMesh||
   o.morphTargetInfluences||o.geometry.groups.length||o.geometry.drawRange.start!==0||
   o.geometry.drawRange.count!==Infinity||o.matrix.determinant()<=0
  ))continue;
  const geometry=mergeGeometries(bolts.map(o=>o.geometry.clone().applyMatrix4(o.matrix)));
  if(!geometry)continue;
  const batch=new T.Mesh(geometry,material);
  batch.name='Wheel fasteners';
  batch.castShadow=first.castShadow;
  batch.receiveShadow=first.receiveShadow;
  pivot.remove(...bolts);
  pivot.add(batch);
 }
}

export class BusVisuals {
 readonly group=new T.Group();
 private source?:T.Group;
 private models?:CabinModels;
 private actors=new Map<string,BusActor>();
 private dead=false;
 readonly ready:Promise<void>;
 readonly errors:string[]=[];
 constructor(){
  this.group.name='Tirana articulated transit';
  const loader=new GLTFLoader();
  const load=async(file:string,attach:(root:T.Group)=>void)=>{
   try{
    const {scene}=await loader.loadAsync(assets+file+'.glb');
    if(this.dead)disposeWeaponResources([scene]);
    else attach(scene);
   }catch(error){
    if(!this.dead){this.errors.push(String(error));console.warn('Tirana bus asset unavailable',file,error);}
   }
  };
  this.ready=Promise.all([
   load('tirana-articulated-bus',root=>{
    this.source=root;
    prepareBusShadows(root);
    prepareTransitWheels(root);
   }),
   load('bus-occupants',root=>{this.models=new CabinModels(root);})
  ]).then(()=>{});
 }
 private create(id:string){
  const root=this.source!.clone();
  root.name=id;
  const rear=root.getObjectByName('ArticulatedRear');
  const wheels=collectRollingWheels(root),doors:T.Object3D[]=[];
  root.traverse(o=>{
   if(o.name.startsWith('Door_')){o.userData.rest=o.position.clone();doors.push(o);}
  });
  const display=typeof document!=='undefined'?new TransitDisplay(root,rear):undefined;
  const actor={root,rear,doors,wheels,display};
  this.actors.set(id,actor);this.group.add(root);
  return actor as BusActor;
 }
 update(state:State,p:Point,dt:number,battery=false,firstPersonId?:string|null){
  if(this.dead||!this.source)return;
  const selected=[...state.cars,...state.traffic].filter(c=>c.model==='tirana-bus'&&
   (c.id===firstPersonId||Math.hypot(c.x-p.x,c.z-p.z)<(battery?150:280)))
   .sort((a,b)=>Number(b.id===firstPersonId)-Number(a.id===firstPersonId)||
    Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z)).slice(0,battery?4:8);
  const keep=new Set(selected.map(c=>c.id));
  for(const [id,a]of this.actors)if(!keep.has(id)){this.release(a);this.actors.delete(id);}
  for(const car of selected){
   const a=this.actors.get(car.id)??this.create(car.id);
   a.root.position.set(car.x,groundHeight(car.x,car.z)+.03,car.z);
   a.root.rotation.set(0,car.heading,0);alignVehicle(a.root,car.heading);
   if(a.rear)a.rear.rotation.y=T.MathUtils.clamp(Math.atan2(Math.sin((car.trailerHeading??car.heading)-car.heading),
    Math.cos((car.trailerHeading??car.heading)-car.heading)),-.5,.5);
   a.root.visible=car.id!==firstPersonId;
   const time=state.elapsed??0;
   const open=a.display?.update(car,time)??(car.doorsUntil??0)>time;
   if(this.models&&!a.cabin)a.cabin=new BusCabin(this.models,a.root,a.rear,car);
   a.cabin?.update(car,time,Math.hypot(car.x-p.x,car.z-p.z),battery,open);
   rollWheels(a.wheels,car.speed,dt);
   for(const door of a.doors){
    const rest=door.userData.rest as T.Vector3;
    door.position.z=T.MathUtils.damp(door.position.z,rest.z+(open?door.name.endsWith('_1')?.45:-.45:0),10,dt);
   }
  }
 }
 private release(a:BusActor){
  a.display?.dispose();a.cabin?.dispose();clearWeaponInstance(a.root);a.root.removeFromParent();
 }
 dispose(){
  if(this.dead)return;
  this.dead=true;
  for(const a of this.actors.values())this.release(a);
  this.actors.clear();
  if(this.source)disposeWeaponResources([this.source]);
  if(this.models){this.models.dispose();disposeWeaponResources([this.models.source]);}
  this.group.removeFromParent();
 }
}
