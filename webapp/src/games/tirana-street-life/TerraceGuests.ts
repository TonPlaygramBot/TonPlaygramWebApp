import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {aim,reach} from '../shared/seatedRig';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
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
 }
 // Folded poses are well outside the authored bind-pose bounding volumes.
 model.traverse(o=>{
  if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true;
  if(o instanceof T.SkinnedMesh){o.computeBoundingSphere();o.computeBoundingBox();}
 });
 pose.rotation.y=-side*Math.PI/2+.064;
 pose.position.set(side*.61,.588,side*.039);
 const rest=head.quaternion.clone(),turn=new T.Quaternion(),angles=new T.Euler();
 return {pose,animate(seconds:number){
  const t=seconds*(side>0?1.05:.9)+side*2;
  angles.set(.05+.048*Math.sin(2.5*t)+.022*Math.sin(4*t),.13*Math.sin(.83*t),.04*Math.sin(t));
  head.quaternion.copy(rest).multiply(turn.setFromEuler(angles));
 }};
}

export class TerraceGuests {
 readonly group=new T.Group();
 private actors:ReturnType<typeof seated>[]=[];
 private started=false;
 private dead=false;
 private target?:CafeTerraceSite;
 private motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):undefined;
 constructor(){
  this.group.name='Terrace · seated guests';this.group.visible=false;
 }
 update(sites:Set<CafeTerraceSite>,viewer:{x:number;z:number},battery:boolean){
  if(this.dead)return;
  const d=(t:CafeTerraceSite)=>Math.hypot(t.x-viewer.x,t.z-viewer.z);
  // Keep the same seats as the camera pans instead of jumping to each nearest table.
  if(battery)this.target=undefined;
  else if(!this.target||!sites.has(this.target)||d(this.target)>27)
   this.target=[...sites].find(t=>d(t)<22);
  const site=this.target;
  this.group.visible=!!site;
  if(!site)return;
  this.group.position.set(site.x,groundHeight(site.x,site.z)+.125,site.z);
  this.group.rotation.y=site.yaw;
  if(this.started)return;
  this.started=true;
  for(const i of [0,1]){
   void new GLTFLoader().loadAsync('/assets/tirana-streets/population/citizen-'+i+'.glb').then(({scene})=>{
    if(this.dead){release(scene);return;}
    try{
     const actor=seated(scene,i===0?1:-1);
     this.actors.push(actor);this.group.add(actor.pose);
    }catch{release(scene);this.group.userData.invalidRig=true;}
   }).catch(()=>{if(!this.dead)this.group.userData.unavailable=true;});
  }
 }
 time(seconds:number){
  if(this.dead||!this.group.visible||this.motion?.matches)return;
  for(const actor of this.actors)actor.animate(seconds);
 }
 dispose(){
  if(this.dead)return;
  this.dead=true;
  release(this.group);this.group.clear();this.target=undefined;this.actors.length=0;
 }
}
