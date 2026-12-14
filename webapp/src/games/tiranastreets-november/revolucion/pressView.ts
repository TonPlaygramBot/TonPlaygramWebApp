import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { humanoidBones, solveHumanoidLimb } from '../street-career/humanoidRig.mjs';
import { calibrateHumanoidFist, mapTuriHandAnatomy, solveHumanoidGrip } from '../street-career/humanoidHands.mjs';
import { clearWeaponInstance as releaseClone } from '../weaponModelResources';
import { slipDuration } from './campaign.mjs';
import { createSlipPose, slipWeight } from './slipPose';
import { fallPose } from './arcadeGrip.mjs';
import type { loadCrowd } from './cast';
import type { loadTuri } from './turi';
import { printPressClothing } from './pressPrint';
import { pressPhone, pressBadge, pressVan } from './pressKit';

type Player=Awaited<ReturnType<typeof loadTuri>>;
type Crowd=Awaited<ReturnType<typeof loadCrowd>>;
type Location={x:number; z:number; yaw:number};
type CameraOperator=Location & {
  vx:number; vz:number; filming:boolean; slipAge:number; wet:number; stagger?:number
};
export type PressFrame={van:Location;crew:CameraOperator[]};
const {smoothstep,clamp,damp}=T.MathUtils;
const sides=['left','right'] as const;

// Copy the body and skeleton only. The original GLB, cloth textures, gear
// meshes and animation clips remain owned by the player. Never inherit the
// player's head visibility, action, mixer, carried objects or camera.
function pressDouble(turi:Player, tally:T.Mesh) {
  const source=turi.broadcast;
  const group=new T.Group(), model=new T.Group();
  group.name='Turi Press';
  model.rotation.y=Math.PI;
  model.add(clone(source.body));
  group.add(model);
  const bones=humanoidBones(model);
  const head=bones.get('head')!,hips=bones.get('hips')!;
  head.scale.copy(source.headScale);
  for (const [key,part] of Object.entries(turi.displayModels)) {
    const item=model.getObjectByName(part.name)!;
    item.visible=key==='mask' || key==='goggles' || key==='helmet';
  }
  const anchor=bones.get('spine2')!;
  const removePrint=printPressClothing(model);
  const mixer=new T.AnimationMixer(model);
  const still=mixer.clipAction(source.idle).play(), walk=mixer.clipAction(source.walk).play();
  const run=mixer.clipAction(source.run).play();
  const hands=mapTuriHandAnatomy(bones);
  for(const side of sides) calibrateHumanoidFist(hands,side);
  const balance=createSlipPose(model,bones);
  const restore=Array.from(bones.values(),bone=>({bone,q:bone.quaternion.clone()}));
  const point=new T.Vector3(), tangent=new T.Vector3(), normal=new T.Vector3(), base=new T.Vector3();
  const phone=pressPhone(), camera=phone.body;
  group.add(camera);
  camera.add(tally);
  tally.position.set(0,-.067,.0054);
  tally.scale.set(.179,.33,.047);
  let initialized=false;
  function update(actor:CameraOperator,speed:number,up:number,time:number,reduced:boolean) {
    balance.restore();
    if (initialized) {
      for (const {bone,q} of restore) bone.quaternion.copy(q);
      hips.position.copy(base);
    }
    initialized=true;
    const slip=reduced ? 0 : slipWeight(actor.slipAge);
    const stride=smoothstep(speed,0,.8)*(1-slip);
    const sprint=smoothstep(speed,2.4,4.1);
    still.setEffectiveWeight(1-stride);
    still.paused=true;
    still.time=source.idle.duration-.34+(reduced ? 0 : .18*Math.cos(time*1.9));
    walk.setEffectiveWeight(stride*(1-sprint));
    run.setEffectiveWeight(stride*sprint);
    walk.time=(time*source.walk.duration*1.3)%source.walk.duration;
    run.time=(time*source.run.duration*1.8)%source.run.duration;
    mixer.update(0);
    model.worldToLocal(hips.getWorldPosition(point));
    point.x=source.origin.x;
    point.z=source.origin.z;
    hips.position.copy(hips.parent!.worldToLocal(model.localToWorld(point)));
    base.copy(hips.position);
    for (const {bone,q} of restore) q.copy(bone.quaternion);
    if(slip>0) balance.apply(actor.slipAge,slip);
    const impact=reduced ? 0 : clamp(actor.stagger??0,0,1);
    bones.get('spine1')!.rotateX(.095*up-.24*impact);
    bones.get('spine2')!.rotateZ(.055*up+.17*impact);
    head.rotateX(.16*(1-up));
    group.worldToLocal(anchor.getWorldPosition(point));
    const tilt=reduced ? 0 : .009*Math.sin(2.35*time)*up;
    camera.position.set(.007+.008*up,point.y-.121+.396*up,point.z-.397-.064*up);
    camera.rotation.set(-.64*(1-up)+.46*slip,.11*(1-up)+tilt,-.21*impact-.45*slip-.09*(1-up));
    camera.updateWorldMatrix(true,false);
    for (const side of sides) {
      const sign=side==='left'?-1:1;
      point.set(sign*.09,sign>0?-.07:-.056,.034);
      tangent.set(sign*.17,.01,-1);
      normal.set(-sign,0,0);
      camera.localToWorld(point);
      tangent.transformDirection(camera.matrixWorld);
      normal.transformDirection(camera.matrixWorld);
      solveHumanoidGrip(model,hands,side,point,tangent,normal,.78);
    }
    tally.visible=up>.85;
  }
  return {group,handset:camera,update,dispose(){
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    releaseClone(model);
    phone.dispose();
    removePrint();
  }};
}

function fieldReporter(crowd:Crowd, seed:number, tally:T.Mesh, handset?:T.Mesh) {
  const person=crowd.createPerson('reporter',seed);
  const group=person.group, frame=group.children[0];
  const broadcast=group.getObjectByName('Reporter camera')!;
  const cam=handset ?? broadcast;
  if(handset) {
    broadcast.visible=false;
    frame.add(handset);
  }
  const bones=humanoidBones(group);
  const point=new T.Vector3();
  const reaction={fall:0,reaction:0};
  group.name='Field camera '+seed;
  cam.add(tally);
  if(handset){
    tally.position.set(0,-.067,.005);
    tally.scale.setScalar(.24);
  } else tally.position.set(0,.117,-.115);
  function update(actor:CameraOperator,speed:number,up:number,time:number,reduced:boolean) {
    const remaining=actor.slipAge<0 ? 0 : 1.3*clamp(1-actor.slipAge/slipDuration,0,1);
    const fall=reduced ? 0 : fallPose(remaining);
    person.animate(time,Math.min(1,speed*.5)*(1-fall),0);
    reaction.fall=remaining;
    reaction.reaction=.35*clamp(actor.stagger??0,0,1);
    person.arcade(reaction,reduced);
    cam.position.set(handset ? 0 : .212,1.13+.41*up-.68*fall,-.405+(handset ? -.071 : .10)*up);
    cam.rotation.set(-.31*(1-up),0,-.53*fall);
    for(const side of sides){
      const support=side==='left';
      if(handset) point.set(support ? -.08 : .08,support ? -.024 : -.055,.027);
      else point.set(support ? -.1 : .085,-.082,support ? -.062 : .051);
      solveHumanoidLimb(frame,bones,side,cam.localToWorld(point));
    }
    tally.visible=up>.85;
  }
  // The shared crowd factory owns the reporters' mixers, geometry and badges.
  return {group,update,dispose(){tally.removeFromParent();handset?.removeFromParent();group.removeFromParent();}};
}

export function createPressView(turi:Player,crowd:Crowd,shadeTemplate:T.Mesh) {
  const group=new T.Group();
  group.name='Tirana 27 · Media';
  const badge=pressBadge();
  const van=pressVan(badge,shadeTemplate);
  const tally=new T.Mesh(new T.BoxGeometry(.046,.025,.021),new T.MeshBasicMaterial({color:0xff3023}));
  tally.name='On air';
  const reporter=pressDouble(turi,tally.clone());
  const people=[reporter,fieldReporter(crowd,4,tally.clone()),fieldReporter(crowd,11,tally.clone())];
  // Keep the on-air light, helmet and moving phone at a distance while
  // replacing the detailed Turi skin with the existing crowd renderer.
  const distant=fieldReporter(crowd,17,tally.clone(),reporter.handset.clone(false));
  distant.group.name='Turi Press · distance';
  const helmet=turi.displayModels.helmet.clone();
  helmet.position.set(0,1.765,0);
  helmet.scale.setScalar(1.12);
  const shell=distant.group.children[0];
  shell.add(helmet);
  humanoidBones(shell).get('head')!.attach(helmet);
  const eye=new T.Vector3();
  let distantActive=false, nextSample=0;
  const lift=[0,0,0];
  const positions=new T.BufferAttribute(new Float32Array(3*3*10),3).setUsage(T.DynamicDrawUsage);
  const drops=new T.Points(new T.BufferGeometry().setAttribute('position',positions),
    new T.PointsMaterial({size:.032,color:0xb3eeff,transparent:true,opacity:.85,depthWrite:false}));
  drops.frustumCulled=false;
  group.add(van.group,drops);
  group.visible=false;
  for(const person of [...people,distant]) {
    const shade=shadeTemplate.clone();
    shade.scale.set(.47,1,.38);
    shade.position.y=.026;
    person.group.add(shade);
    group.add(person.group);
  }
  let last:PressFrame|null|undefined, previous=0, dead=false;
  function update(press:PressFrame|null|undefined,dt:number,time:number,reduced:boolean,viewer?:T.Vector3,interview=false) {
    if(dead)return;
    group.visible=!!press;
    if(!press) { last=null; return; }
    const reset=last!==press || previous>time;
    last=press;
    previous=time;
    const {x,z,yaw}=press.van;
    van.group.position.set(x,0,z);
    van.group.rotation.y=yaw;
    // Transform once for districts viewed from the open city. Hysteresis
    // prevents switching between models on every camera bob at the boundary.
    if(viewer)group.worldToLocal(eye.copy(viewer));
    const lead=press.crew[0], limit=!reset && distantActive ? 20 : 24;
    const far=!!(viewer && lead && (eye.x-lead.x)**2 + eye.y**2 + (eye.z-lead.z)**2 > limit*limit);
    if(reset || far!==distantActive)nextSample=0;
    distantActive=far;
    distant.group.visible=far;
    people[0].group.visible=!far;
    let count=0;
    for(let i=0;i<people.length;i++) {
      const person=i===0 && far ? distant : people[i], actor=press.crew[i];
      person.group.visible=!!actor;
      if (!actor) continue;
      person.group.position.set(actor.x,0,actor.z);
      // During a field report Turi Press turns and raises his phone to
      // film the player. Keep the district's own idle pose untouched.
      const responding=interview && i===0 && !!viewer && actor.slipAge<0 && !actor.stagger;
      const yaw=responding ? Math.atan2(actor.x-eye.x,actor.z-eye.z) : actor.yaw;
      const delta=yaw-person.group.rotation.y;
      if (responding && !reset && !reduced)
        person.group.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-6*dt));
      else person.group.rotation.y=yaw;
      const up=(actor.filming || responding) && actor.slipAge<0 && !(actor.stagger && actor.stagger>.3) ? 1 : 0;
      lift[i]=reduced || reset ? up : damp(lift[i],up,12,dt);
      if (!far || time>=nextSample || actor.slipAge>=0 || actor.stagger) {
        person.update(actor,Math.hypot(actor.vx,actor.vz),lift[i],time,reduced);
      }
      if (actor.wet>0 && !reduced) {
        const height=actor.slipAge<0 ? 1.71 : 1.71-.74*slipWeight(actor.slipAge);
        for(let n=0;n<10;n++) {
          const t=(time*1.95+n*.133+i*.33)%1, angle=n*2.4+i;
          const radius=.192+t*.193;
          positions.setXYZ(count++,actor.x+radius*Math.cos(angle),height*(1-t*t),actor.z+radius*Math.sin(angle));
        }
      }
    }
    if (far && time>=nextSample)nextSample=time+.083;
    drops.visible=count>0;
    drops.geometry.setDrawRange(0,count);
    if(count) positions.needsUpdate=true;
  }
  function dispose(){
    if(dead)return;
    dead=true;
    last=null;
    group.removeFromParent();
    for(const person of people)person.dispose();
    helmet.removeFromParent();
    distant.dispose();
    van.dispose();
    drops.geometry.dispose();
    drops.material.dispose();
    badge.geometry.dispose();
    badge.material.map!.dispose();
    badge.material.dispose();
    tally.geometry.dispose();
    tally.material.dispose();
    group.clear();
  }
  return {group,update,dispose};
}
