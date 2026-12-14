import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {shopOpen} from './retailClock';
import {aim,reach} from '../shared/seatedRig';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {hash} from '../tirana-city-completion/placementCore.mjs';
import type {CafeTerraceSite} from './outdoorCafeCore.mjs';

// One private GLB per guest, loaded only on approaching a detailed table.
// Unlike the traffic fleet, these models never share materials or skeletons.
function release(root:T.Group){
 const resources=new Set<{dispose():void}>();
 root.traverse(o=>{
  if(!(o instanceof T.Mesh))return;
  if(o instanceof T.SkinnedMesh)resources.add(o.skeleton);
  resources.add(o.geometry);
  for(const material of Array.isArray(o.material)?o.material:[o.material]){
   resources.add(material);
   for(const v of Object.values(material))if(v instanceof T.Texture)resources.add(v);
  }
 });
 resources.forEach(r=>r.dispose());
 root.removeFromParent();
}

const jackets=[
 [0x405887,0x9d463b],[0xb78847,0x3b4968],[0x497063,0xc3774f],
 [0x9b4557,0x374f53],[0x535964,0xb7a577],[0x725489,0x418196],
 [0x334256,0x81896a],[0x2c6f73,0xbb835d]
];

// These are private city population rigs. Style them in bind space before
// posing, so the hem and hairline stay attached to the authored skin.
function dress(model:T.Group,side:number){
 model.traverse(part=>{
  if(!(part instanceof T.SkinnedMesh)||!(part.material instanceof T.MeshStandardMaterial))return;
  const cloth=part.material,geo=part.geometry,pos=geo.getAttribute('position');
  if(part.name==='Wolf3D_Outfit_Bottom'){
   // The source trousers have a warm tan texture. Add a cool denim dye.
   cloth.color.setHex(side>0?0x325789:0x474852);
   cloth.roughness=.91;
  }else if(part.name==='Wolf3D_Outfit_Top'){
   cloth.color.setHex(side>0?0x387267:0xa04335);
   // The long coat hangs through the chair in a seated pose. Gather its
   // lower portion at the waist while keeping the original sleeve lengths.
   for(let i=0;i<pos.count;i++){
    const y=pos.getY(i);
    if(y<1.08&&Math.abs(pos.getX(i))<.25)pos.setY(i,1.08-(1.08-y)*.21);
   }
   geo.computeVertexNormals();
  }else if(part.name==='Wolf3D_Head'&&side>0){
   const tones=new T.BufferAttribute(new Float32Array(pos.count*3),3);
   const tint=new T.Color(),brown=new T.Color(0x472b20);
   for(let i=0;i<pos.count;i++){
    const y=pos.getY(i),z=pos.getZ(i),x=Math.abs(pos.getX(i));
    const line=1.743+.42*z-.22*x+.016*Math.sin(33*z);
    const mix=T.MathUtils.smoothstep(y,line-.007,line+.012);
    tint.setHex(0xffffff).lerp(brown,mix);
    tones.setXYZ(i,tint.r,tint.g,tint.b);
   }
   geo.setAttribute('color',tones);cloth.vertexColors=true;
  }
 });
}

function seated(model:T.Group,side:number){
 dress(model,side);
 const pose=new T.Group();pose.add(model);
 const gesture:{bone:T.Object3D;idle:T.Quaternion;lift:T.Quaternion}[]=[];
 const jacket=model.getObjectByName('Wolf3D_Outfit_Top');
 let phase=0;
 const hips=model.getObjectByName('Hips'),head=model.getObjectByName('Head');
 const height=new T.Box3().setFromObject(model).getSize(new T.Vector3()).y;
 if(!hips||!head||!(height>.1))throw Error('Unexpected café guest rig');
 model.scale.multiplyScalar((side>0?1.72:1.65)/height);
 model.position.sub(hips.getWorldPosition(new T.Vector3()));
 for(const arm of ['Left','Right']){
  const sign=arm==='Left'?1:-1,x=sign*.108;
  reach(pose,[arm+'UpLeg',arm+'Leg',arm+'Foot'],new T.Vector3(x,-.49,.34),new T.Vector3(x,-.045,.7));
  const foot=model.getObjectByName(arm+'Foot')!,toe=model.getObjectByName(arm+'ToeBase')!;
  aim(pose,foot,toe,foot.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,-.04,.18)));
  const onTable=sign===side;
  const goal=onTable?new T.Vector3(sign*.14,.242,.346):new T.Vector3(sign*.133,.084,.217);
  reach(pose,[arm+'Arm',arm+'ForeArm',arm+'Hand'],goal,new T.Vector3(sign*.35,-.05,.095));
  const hand=model.getObjectByName(arm+'Hand')!,finger=model.getObjectByName(arm+'HandMiddle1');
  if(finger)aim(pose,hand,finger,goal.clone().add(new T.Vector3(-sign*.044,-.013,.085)));
  if(onTable){
   // Solve both endpoints while the rig is in local space. The render loop
   // blends quaternions only, with no repeated IK or world matrix updates.
   const bones=[model.getObjectByName(arm+'Arm')!,model.getObjectByName(arm+'ForeArm')!,hand];
   const idle=bones.map(b=>b.quaternion.clone().normalize());
   const lift=new T.Vector3(sign*.185,.408,.245);
   reach(pose,[arm+'Arm',arm+'ForeArm',arm+'Hand'],lift,new T.Vector3(sign*.36,.025,.13));
   if(finger)aim(pose,hand,finger,lift.clone().add(new T.Vector3(-sign*.046,.06,.07)));
   bones.forEach((bone,i)=>{
    gesture.push({bone,idle:idle[i],lift:bone.quaternion.clone().normalize()});
    bone.quaternion.copy(idle[i]);
   });
  }
 }
 // Folded poses are well outside the authored bind-pose bounding volumes.
 model.traverse(o=>{
  if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true;
  if(o instanceof T.SkinnedMesh){o.computeBoundingSphere();o.computeBoundingBox();}
 });
 pose.rotation.y=-side*Math.PI/2+.064;
 pose.position.set(side*.61,.588,side*.039);
 const rest=head.quaternion.clone(),turn=new T.Quaternion(),angles=new T.Euler();
 return {pose,arrive(seed:number){
  phase=(seed%109)*.1;
  if(jacket instanceof T.Mesh&&jacket.material instanceof T.MeshStandardMaterial)
   jacket.material.color.setHex(jackets[seed%jackets.length][side>0?0:1]);
 },animate(seconds:number,still:boolean){
  // Opposite turns leave a short listening pause before the reply.
  const t=seconds+phase,beat=((t+(side>0?0:5.5))%11+11)%11;
  const talk=still?0:T.MathUtils.smoothstep(beat,.25,1.15)*(1-T.MathUtils.smoothstep(beat,3.4,4.4));
  const lift=talk*(.74+.21*Math.sin(beat*5.3));
  for(const {bone,idle,lift:up} of gesture)bone.quaternion.copy(idle).slerp(up,lift);
  const nod=(1-talk)*Math.max(0,Math.sin(beat*1.8))**6;
  angles.set(.04+.03*Math.sin(2.5*t)+.105*nod-.028*talk,.105*Math.sin(.83*t)*side,.028*Math.sin(t));
  head.quaternion.copy(rest);
  if(!still)head.quaternion.multiply(turn.setFromEuler(angles));
 }};
}

export class TerraceGuests {
 readonly group=new T.Group();
 private actors:ReturnType<typeof seated>[]=[];
 private started=false;
 private dead=false;
 private target?:CafeTerraceSite;
 private still=false;
 private motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):undefined;
 constructor(){
  this.group.name='Terrace · seated guests';this.group.visible=false;
 }
 update(sites:Set<CafeTerraceSite>,viewer:{x:number;z:number},battery:boolean,minute?:number){
  if(this.dead)return;
  const d=(t:CafeTerraceSite)=>Math.hypot(t.x-viewer.x,t.z-viewer.z);
  // Keep the same seats as the camera pans instead of jumping to each nearest table.
  const previous=this.target;
  if(battery)this.target=undefined;
  else if(!this.target||!sites.has(this.target)||d(this.target)>27||shopOpen(this.target.id,minute)===false)
   this.target=[...sites].find(t=>d(t)<22&&shopOpen(t.id,minute)!==false);
  const site=this.target;
  this.group.visible=!!site;
  if(!site)return;
  this.group.position.set(site.x,groundHeight(site.x,site.z)+(site.deckLevel??.125),site.z);
  this.group.rotation.y=site.yaw;
  if(site!==previous)for(const actor of this.actors)actor.arrive(hash(site.id));
  if(this.started)return;
  this.started=true;
  for(const i of [0,1]){
   void new GLTFLoader().loadAsync('/assets/tirana-streets/population/citizen-'+i+'.glb').then(({scene})=>{
    if(this.dead){release(scene);return;}
    try{
     const actor=seated(scene,i===0?1:-1);
     if(this.target)actor.arrive(hash(this.target.id));
     this.actors.push(actor);this.group.add(actor.pose);
    }catch{release(scene);this.group.userData.invalidRig=true;}
   }).catch(()=>{if(!this.dead)this.group.userData.unavailable=true;});
  }
 }
 time(seconds:number){
  if(this.dead||!this.group.visible)return;
  const still=!!this.motion?.matches;
  if(still&&this.still)return;
  this.still=still;
  for(const actor of this.actors)actor.animate(seconds,still);
 }
 dispose(){
  if(this.dead)return;
  this.dead=true;
  release(this.group);this.group.clear();this.target=undefined;this.actors.length=0;
 }
}
