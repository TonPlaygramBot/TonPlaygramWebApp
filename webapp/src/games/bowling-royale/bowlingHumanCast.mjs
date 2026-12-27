import { prepareCareerTuri } from '../shared/careerTuri.mjs';
import * as T from 'three';
import {HumanModelLoader} from '../tiranastreets-november/HumanModelLoader';
import {loadPlayerModelBytes} from '../tiranastreets-november/playerModelBytes.mjs';
import {selectedPlayerUrl} from '../tiranastreets-november/playerCatalog.mjs';
import {hideAuthoredPlayerWeapon,normalizePlayableHuman,humanoidBoneGroups,solveHumanoidLimb,HumanoidLegPose} from '../tiranastreets-november/street-career/humanoidRig.mjs';
import {BOWLING_VENUE} from './bowlingVenueLayout.mjs';
import {bowlingTurnWaypoints,createBowlingTurnTravel} from './bowlingTurnMotion.mjs';
import {bowlingDeliveryPose,BOWLING_CAST_WINDUP_MS} from './bowlingCastMotion.mjs';

// Reuse the bundled, clothed city citizens (existing Ready Player Me terms).
// Both source files include full jackets, trousers and shoes; never fall back
// to the unoutfitted sports base meshes. Turi keeps his exact selected asset.
const RIVAL='/assets/tirana-streets/population/citizen-0.glb';
const TEAMMATE='/assets/tirana-streets/population/citizen-1.glb';
const required=['hips','head','rightarm','rightforearm','righthand','leftupleg','leftleg','leftfoot'];
function disposeVisual(root){
 const gs=new Set(),ms=new Set(),ts=new Set(),ss=new Set(),images=new Set();
 root.traverse(node=>{
  if(node.geometry)gs.add(node.geometry);
  if(node.isSkinnedMesh&&node.skeleton)ss.add(node.skeleton);
  for(const m of (Array.isArray(node.material)?node.material:[node.material]))if(m)ms.add(m);
 });
 for(const m of ms)for(const candidate of Object.values(m))if(candidate?.isTexture)ts.add(candidate);
 root.removeFromParent();
 for(const g of gs)g.dispose();
 for(const s of ss)s.dispose();
 for(const m of ms)m.dispose();
 for(const t of ts){if(typeof t.image?.close==='function')images.add(t.image);t.dispose();}
 for(const i of images)i.close();
}
async function importActor(url,renderer,signal){
 const loader=new HumanModelLoader();let parsed;
 try{
  loader.configure(renderer);
  const bytes=await loadPlayerModelBytes(url,{signal});
  parsed=await loader.parseAsync(bytes,new URL('.',new URL(url,window.location.href)).href);
  if(signal.aborted)throw new DOMException('Bowling cast closed','AbortError');
  hideAuthoredPlayerWeapon(parsed.scene);
  const model=normalizePlayableHuman(parsed.scene);
  if(url===selectedPlayerUrl())prepareCareerTuri(model,renderer.capabilities.getMaxAnisotropy());
  const bones=humanoidBoneGroups(parsed.scene).find(group=>required.every(id=>group.has(id)));
  if(!bones)throw Error('This character has no compatible bowling rig.');
  const mixer=new T.AnimationMixer(parsed.scene);
  const clip=(...names)=>parsed.animations.find(animation=>names.some(name=>animation.name.toLowerCase()===name));
  const idleClip=clip('idle','idle_normal');
  const stepClip=clip('walk','walking');
  const idle=idleClip?mixer.clipAction(idleClip):null,step=stepClip?mixer.clipAction(stepClip):null;
  const rotations=new Map();
  for(const id of ['hips','spine','head','rightarm','rightforearm','righthand','leftarm','leftforearm','lefthand','leftupleg','leftleg','leftfoot','rightupleg','rightleg','rightfoot']){
    const bone=bones.get(id);if(bone)rotations.set(bone,bone.quaternion.clone());
  }
  const fingers=[...bones].filter(([id])=>/^righthand(?:thumb|index|middle|ring|pinky)[123]$/.test(id)).map(([id,bone])=>({id,bone,rest:bone.quaternion.clone()}));
  const footRest=new Map();
  for(const k of ['leftfoot','rightfoot'])if(bones.get(k))footRest.set(k,bones.get(k).getWorldQuaternion(new T.Quaternion()));
  idle?.play();
  return {model,bones,footRest,fingers,rotations,mixer,idle,step,root:parsed.scene,state:null,legPose:new HumanoidLegPose(model,bones),seated:0,
   clips:parsed.animations.map(c=>c.name),
   dispose(){mixer.stopAllAction();mixer.uncacheRoot(parsed.scene);disposeVisual(model);}};
 }catch(error){if(parsed)disposeVisual(parsed.scene);throw error;}finally{loader.dispose();}
}

export function makeBowlingHumanCast(renderer,scene,onChange,host,{onTurnReady=()=>{},reduced=false}={}){
 const owner=new AbortController(),signal=owner.signal;
 const models={hero:null,rival:null,teammate:null};
 let stance={x:0,z:2.3,isAi:false};
 let previous=null,travel=null,queuedTurn=null,turnReady=true,initialized=false;
 const seated={hero:{point:BOWLING_VENUE.heroSeat||[-4.077,.514,6.214],yaw:BOWLING_VENUE.heroSeatYaw??-2.980},rival:{point:BOWLING_VENUE.rivalSeat?.[1]===.514?BOWLING_VENUE.rivalSeat:[-5.221,.514,5.762],yaw:BOWLING_VENUE.rivalSeatYaw??2.226}};
 const approach=()=>[stance.x-.4,-.04,stance.z+1.83];
 const active=()=>stance.isAi?'rival':'hero';
 function readiness(value){if(turnReady!==value){turnReady=value;onTurnReady(value);}}

 const tag=(kind,status)=>{
  host.dataset[{hero:'bowlingTuri',rival:'bowlingRival',teammate:'bowlingTeammate'}[kind]]=status;
  onChange(kind,status);
 };
 const ready=(kind,asset)=>importActor(asset,renderer,signal).then(actor=>{
  if(signal.aborted){actor.dispose();return;}
  models[kind]=actor;scene.add(actor.model);
  positionIdle(kind,0);
  actor.model.name=kind==='hero'?'Original Turi bowling':kind==='rival'?'Original arcade rival':'Original bowling spectator';
  tag(kind,kind==='hero'?'original':actor.idle?'authored-idle':'procedural-rig');
 }).catch(()=>{if(!signal.aborted)tag(kind,'unavailable');});
 tag('hero','loading');tag('rival','loading');tag('teammate','loading');
 void ready('hero',selectedPlayerUrl());void ready('rival',RIVAL);void ready('teammate',TEAMMATE);
 const contact=new T.Vector3(), foot=new T.Vector3();
 const direction=new T.Vector3(), knuckle=new T.Vector3(), point=new T.Vector3();
 const world=new T.Quaternion(),parent=new T.Quaternion(),delta=new T.Quaternion();
 function watch(actor,x,z,isActive,dt){
  if(!actor)return;
  const {model,bones,idle,step,mixer}=actor;
  model.position.set(x,-.04,z);model.rotation.set(0,isActive?Math.PI:Math.PI*.80,0);
  if(actor.state!=='idle'){
   step?.stop();idle?.reset().play();actor.state='idle';
  }
  for(const [bone,base] of actor.rotations)bone.quaternion.copy(base);
  for(const f of actor.fingers)f.bone.quaternion.copy(f.rest);
  mixer.update(dt);
  if(!idle){relaxArm(actor,'left');relaxArm(actor,'right');}
  const head=bones.get('head');if(head&&!idle)head.rotateX(.10);
  model.updateMatrixWorld(true);
 }
 const local=new T.Vector3(),worldTarget=new T.Vector3();
 function resetActor(actor){
  const {bones,mixer,idle,step}=actor;idle?.stop();step?.stop();
  for(const [bone,base] of actor.rotations)bone.quaternion.copy(base);
  for(const f of actor.fingers)f.bone.quaternion.copy(f.rest);
  mixer.update(0);actor.state='travel';
 }
 function restTarget(actor,x,y,z){
  local.set(x,y,z).applyAxisAngle(T.Object3D.DEFAULT_UP,actor.model.rotation.y).add(actor.model.position);
  return worldTarget.copy(local);
 }
 // No authored idle/walk clips are present in the clothed resident assets.
 // Their rest pose is an A-stance: use the actual rig for relaxed hands and
 // a small swing instead of leaving the arms suspended sideways.
 function relaxArm(actor,side,swing=0,balance=0){
  const {model,bones}=actor,hips=bones.get('hips'),hand=bones.get(side+'hand');
  if(!hips||!hand||!bones.get(side+'forearm'))return;
  const sign=Math.sign(actor.legPose.feet.get(side)?.x)||(side==='left'?1:-1);
  hips.getWorldPosition(point);
  direction.set(sign*(.24+.12*balance),-.12,.04+swing)
   .applyAxisAngle(T.Object3D.DEFAULT_UP,model.rotation.y);
  contact.copy(point).add(direction);
  solveHumanoidLimb(model,bones,side,contact);
 }
 function sittingPose(actor,amount,seatTop){
  const {model,bones}=actor;
  model.updateMatrixWorld(true);
  const hips=bones.get('hips').getWorldPosition(point);
  model.position.y+=(seatTop+.11-hips.y)*amount;
  model.updateMatrixWorld(true);
  for(const side of ['left','right']){
   const sign=Math.sign(actor.legPose.feet.get(side)?.x)||(side==='left'?1:-1);
   const toe=bones.get(side+'foot'),hand=bones.get(side+'hand'),knee=bones.get(side+'leg');
   if(toe){
    toe.getWorldPosition(foot);
    const target=restTarget(actor,sign*.13,.055-model.position.y,.40);
    foot.lerp(target,amount);solveHumanoidLimb(model,bones,side,foot,true);
   }
   if(hand&&knee){
    hand.getWorldPosition(foot);knee.getWorldPosition(contact);
    contact.y+=.10;foot.lerp(contact,amount);
    solveHumanoidLimb(model,bones,side,foot);
   }
  }
 }
 function applyTravel(actor,kind,frame){
  resetActor(actor);actor.model.position.fromArray(frame.pos);actor.model.rotation.set(0,frame.yaw,0);
  actor.model.updateMatrixWorld(true);
  if(frame.speed>.05){
   actor.legPose.update(frame.distance*10,Math.min(2.5,frame.speed*1.4));
   const sway=Math.sin(frame.distance*10)*Math.min(.16,frame.speed*.08);
   relaxArm(actor,'left',sway);relaxArm(actor,'right',-sway);
  }else if(!actor.idle){relaxArm(actor,'left');relaxArm(actor,'right');}
  if(frame.sit>0)sittingPose(actor,frame.sit,seated[kind].point[1]);
  actor.seated=frame.sit;host.dataset[kind==='hero'?'bowlingHeroPose':'bowlingRivalPose']=frame.sit>.99?'seated':frame.speed>.05?'walking':frame.sit>.01?'sitting':'standing';
 }
 function placeSeated(kind){
   const actor=models[kind],seat=seated[kind];if(!actor||actor.state==='seated')return;
   applyTravel(actor,kind,{pos:[seat.point[0],-.04,seat.point[2]],yaw:seat.yaw,sit:1,speed:0,distance:0});actor.state='seated';
 }
 function positionIdle(kind,dt){
  if(travel?.kind===kind)return;
  const actor=models[kind];if(!actor)return;
  if(kind===active()){
    if(travel||queuedTurn)return;
    watch(actor,stance.x-.47,stance.z+1.79,true,dt);actor.seated=0;
    host.dataset[kind==='hero'?'bowlingHeroPose':'bowlingRivalPose']='standing';
  }else if(kind==='hero'||kind==='rival')placeSeated(kind);
  else watch(actor,3.61,5.43,false,dt);
 }
 function startTravel(kind,sitting){
   const actor=models[kind];if(!actor)return false;
   const from={pos:actor.model.position.toArray(),yaw:actor.model.rotation.y,sit:actor.seated||0};
   from.pos[1]=-.04;
   const seat=seated[kind];
   const path=bowlingTurnWaypoints(from,seat.point,seat.yaw,approach(),sitting);
   travel={kind,sitting,path:createBowlingTurnTravel(path)};
   return true;
 }
 function nextTurn(){
  if(queuedTurn){const incoming=queuedTurn;queuedTurn=null;if(startTravel(incoming,false))return;}
  travel=null;readiness(true);
 }
 function focus(x,z,isAi){
  const last=active();stance={x,z,isAi};previous=null;
  const now=active();
  if(initialized&&last!==now){
    if(reduced){travel=queuedTurn=null;readiness(true);idle();return;}
    readiness(false);queuedTurn=now;
    if(!startTravel(last,true))nextTurn();
  }
  initialized=true;idle();
 }
 function idle(dt=0){
  if(travel){
   const task=travel,actor=models[task.kind];
   if(!actor){nextTurn();}
   else {
    const frame=task.path.step(dt);applyTravel(actor,task.kind,frame);
    if(frame.done){travel=null;if(task.sitting)nextTurn();else readiness(true);}
   }
  }
  positionIdle('hero',dt);positionIdle('rival',dt);positionIdle('teammate',dt);
 }
 function arm(actor,pose,blend,radius){
  const {model,bones}=actor,hand=bones.get('righthand');
  contact.fromArray(pose.wrist);
  // During the final slide keep the wrist outside the ball envelope.
  // A target inside the sphere makes the authored fingers cross the shell.
  if(pose.planted>0){
   direction.fromArray(pose.ball);
   contact.sub(direction);
   if(contact.lengthSq()>1e-6)contact.setLength(T.MathUtils.lerp(contact.length(),Math.max(contact.length(),radius+.16),pose.planted*blend));
   contact.add(direction);
  }
  solveHumanoidLimb(model,bones,'right',contact);
  // Point the finger fan at the ball without rolling the authored palm about the wrist.
  const anchor=bones.get(radius<.15?'righthandmiddle3':'righthandmiddle1');
  if(anchor&&hand.parent){
   hand.getWorldPosition(point);anchor.getWorldPosition(knuckle);
   direction.fromArray(pose.ball).sub(point);
   if(direction.lengthSq()>1e-6&&knuckle.sub(point).lengthSq()>1e-6){
    hand.getWorldQuaternion(world);hand.parent.getWorldQuaternion(parent);
    world.premultiply(delta.setFromUnitVectors(knuckle.normalize(),direction.normalize()));
    hand.quaternion.slerp(parent.invert().multiply(world),blend*(radius<.15?T.MathUtils.lerp(.74,.98,pose.planted):.74));
   }
  }
  for(const {id,bone,rest} of actor.fingers){
   bone.quaternion.copy(rest);
   const joint=Number(id.at(-1));
   // Only small finger curls; pose-specific reach is owned by hand IK above.
   bone.rotateZ((id.includes('thumb')?-.11:.14)*blend*(joint===1?1:.65));
  }
 }
 function pose(elapsed,x,z,radius,isAi,rolling=0,strike=false){
  const actor=isAi?models.rival:models.hero;if(!actor)return null;
  const p=bowlingDeliveryPose(elapsed,x,z,radius);
  // The regulation-size ball sits lower than the legacy oversized visual.
  // Lower the lunge and increase forward hip flex only as the foot plants.
  const metric=T.MathUtils.smoothstep(.29-radius,0,.182);
  p.body[1]-=.14*metric*p.planted;
  p.lean+=.17*metric*p.planted;
  // The clothed resident has no authored walk/lunge clips. Its longer leg
  // geometry requires a higher pelvis; a deeper forward flex keeps contact.
  if(!actor.step){p.body[1]+=.14*metric*p.planted;p.lean+=.11*metric*p.planted;p.body[2]+=.35*metric*p.planted;}
  const {model,bones,mixer,idle,step}=actor;
  if(actor.state!=='delivery'){idle?.stop();step?.reset().play();actor.state='delivery';}
  for(const [bone,base] of actor.rotations)bone.quaternion.copy(base);
  if(step){step.time=p.gait*step.getClip().duration*.90;mixer.update(0);}
  const settle=T.MathUtils.smoothstep(rolling,0,.72);
  model.position.fromArray(p.body);model.position.y+=.19*settle;
  model.rotation.set(-p.lean*(1-settle),Math.PI,0);
  bones.get('spine')?.rotateX(.13*p.planted*(1-settle));
  bones.get('head')?.rotateX(-.09*p.planted+.24*settle*(strike?-.65:.25));
  model.updateMatrixWorld(true);
  if(p.planted>.01){
   const b=bones.get('leftfoot');
   if(b){b.getWorldPosition(foot);foot.lerp(contact.set(x-.56,actor.step?.055:.100,z+.29),p.planted*(1-settle));
     solveHumanoidLimb(model,bones,'left',foot,true);}
  }
  if(!step&&p.planted>.01){
   const b=bones.get('rightfoot');if(b){
    b.getWorldPosition(foot);
    foot.lerp(contact.set(x-.16,.15,z+1.02),p.planted*(1-settle));
    solveHumanoidLimb(model,bones,'right',foot,true);
   }
  }
  if(!step&&p.planted>.01){
   for(const key of ['leftfoot','rightfoot']){
    const b=bones.get(key),rest=actor.footRest.get(key);if(!b?.parent||!rest)continue;
    world.setFromAxisAngle(T.Object3D.DEFAULT_UP,Math.PI).multiply(rest);
    b.parent.getWorldQuaternion(parent);
    b.quaternion.slerp(parent.invert().multiply(world),p.planted*(1-settle));
   }
  }
  if(rolling>0){
   p.wrist[1]+=Math.sin(Math.PI*Math.min(1,rolling/.56))*.65;
   p.wrist[2]-=Math.sin(Math.PI*Math.min(1,rolling/.65))*.25;
  }
  if(!step){relaxArm(actor,'left',-.08*p.planted*(1-settle),p.planted*(1-settle));relaxArm(actor,'right');}
  if(settle<.98)arm(actor,p,1-settle,radius);
  // Keep the ball at the solved hand throughout the windup. The last part of
  // the slide blends to the unmodified physics splice instead of snapping.
  if(rolling===0&&elapsed<BOWLING_CAST_WINDUP_MS){
   bones.get('righthand').getWorldPosition(point);
   direction.fromArray(p.ball).sub(point);
   const fade=1-T.MathUtils.smoothstep(elapsed/BOWLING_CAST_WINDUP_MS,.92,1);
   if(direction.lengthSq()>1e-6){
    direction.setLength(T.MathUtils.lerp(direction.length(),radius+.16,fade));
    point.add(direction);p.ball=[point.x,Math.max(radius,point.y),point.z];
   }
  }
  if(strike&&rolling>.72){
   const peak=Math.sin(Math.PI*T.MathUtils.smoothstep(rolling,.72,1.6));
   bones.get('leftarm')?.rotateZ(-peak*.28);
   bones.get('head')?.rotateX(-peak*.15);
  }
  previous=p;host.dataset.bowlingMark=p.phase;
  return p;
 }
 return {focus,idle,pose,turnReady:()=>turnReady,travelling:()=>Boolean(travel||queuedTurn),hasAuthoredIdle:()=>Object.values(models).some(actor=>actor?.idle),has:isAi=>Boolean(isAi?models.rival:models.hero),current:()=>previous,
  dispose(){owner.abort();for(const actor of Object.values(models))actor?.dispose();delete host.dataset.bowlingTuri;delete host.dataset.bowlingRival;delete host.dataset.bowlingTeammate;delete host.dataset.bowlingMark;delete host.dataset.bowlingHeroPose;delete host.dataset.bowlingRivalPose;}};
}
