import {createSportsPushPose,limitRecoveryJoint} from './SnowRecoverySportsPose';
import * as T from 'three';
import {createSnowRagdoll,snowCrashLaunchVelocity,type CrashRoute} from './SnowRagdoll';
import {createWinterSignedHinges} from './winterSignedHinge.mjs';
import manifest from './winter-recovery-manifest.json';
import pose from './winter-rider-pose.json';
import type {SnowRoute,SnowSledFrame,SnowSledVisual} from './contracts';
import type {SledFrame} from './SnowSledDriver';
import type {createSnowRecovery,SettledObservation} from './SnowRecovery';
type State=ReturnType<ReturnType<typeof createSnowRecovery>['snapshot']>;
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
export function createSnowRecoveryPhysicalHost(route:SnowRoute,actor:SnowSledVisual){
 if(!actor.launchSled||!actor.recoveryRider||!actor.recoveryStanding||!actor.recoveryMotion||!actor.recoverySeated||!(route as unknown as CrashRoute).geometry)throw Error('Missing exact private recovery model');
 const rider=actor.recoveryRider,sled=actor.launchSled,standing=actor.recoveryStanding;
 const originalSledP=sled.position.clone(),originalSledQ=sled.quaternion.clone(),originalRiderP=rider.position.clone(),originalRiderQ=rider.quaternion.clone();
 const rig=new Map<string,T.Bone>();rider.traverse(o=>{if((o as T.Bone).isBone)rig.set(o.name,o as T.Bone)});
 const pushPose=createSportsPushPose(rider,actor.recoveryMotion,sled);
 const rag=createSnowRagdoll({rider,sled,route:route as unknown as CrashRoute,signedHinges:createWinterSignedHinges(manifest,pose)});
 let observationAttempted=0,observationAccepted=false;
 let phase='',phaseStarted=0,sourceP=v(0,0,0),sourceQ=new T.Quaternion(),sourceBones=new Map<string,T.Quaternion>(),sourceSledP=v(0,0,0),sourceSledQ=new T.Quaternion();
 let seatedP=v(0,0,0),seatedQ=new T.Quaternion(),seatedBones=new Map<string,T.Quaternion>();
 const worldP=(o:T.Object3D,p:T.Vector3)=>{o.parent?.updateWorldMatrix(true,false);o.position.copy(o.parent?o.parent.worldToLocal(p.clone()):p);};
 const worldQ=(o:T.Object3D,q:T.Quaternion)=>o.quaternion.copy(o.parent?o.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q):q);
 const snap=()=>{sourceP=rider.getWorldPosition(v(0,0,0));sourceQ=rider.getWorldQuaternion(new T.Quaternion());sourceSledP=sled.getWorldPosition(v(0,0,0));sourceSledQ=sled.getWorldQuaternion(new T.Quaternion());sourceBones=new Map([...rig].map(([name,b])=>[name,b.quaternion.clone()]));};
 function begin(f:SnowSledFrame){actor.recoverySeated!();actor.group.updateMatrixWorld(true);seatedP=rider.position.clone();seatedQ=rider.quaternion.clone();seatedBones=new Map([...rig].map(([name,b])=>[name,b.quaternion.clone()]));observationAttempted=0;observationAccepted=false;const result=rag.begin({linearVelocity:snowCrashLaunchVelocity(route as unknown as CrashRoute,f)});phase='crashed';return result;}
 function crashStep(dt:number,accept:(o:SettledObservation)=>boolean){if(!rag.active())return;rag.advance(dt);const observed=rag.observeResting();if(observed){observationAttempted++;observationAccepted=accept(observed);}if(observed&&observationAccepted){if(!rag.releaseResting())throw Error('Recovery release failed');phase='settled';snap();}}
 const trajectory=(f:SledFrame)=>{const p=route.sample(f.distance,f.lateral),yaw=Math.atan2(p.tangentX,p.tangentZ);return {p:v(p.x,p.y,p.z),q:new T.Quaternion().setFromAxisAngle(v(0,1,0),yaw),forward:v(p.tangentX,0,p.tangentZ)};};
 function poseRecovery(state:State){if(state.phase==='crashed'||state.phase==='settled')return;
 if(phase!==state.phase){phase=state.phase;phaseStarted=state.frame.elapsed;snap();if(phase==='pushing'||phase==='repositioning')pushPose.reset();}
 const t=trajectory(state.frame),back=t.p.clone().addScaledVector(t.forward,-1.05),floor=route.sampleWorld?.(back.x,back.z)?.y;back.y=floor??t.p.y;
 const smooth=(x:number)=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 if(state.phase==='rising'){const a=smooth(state.phaseTime/.8),walk=state.approach,standAt=walk?v(walk.x,walk.y,walk.z):back,standQ=walk?new T.Quaternion().setFromAxisAngle(v(0,1,0),walk.yaw):t.q;worldP(rider,sourceP.clone().lerp(standAt,a));worldQ(rider,sourceQ.clone().slerp(standQ,a));worldP(sled,walk?sourceSledP:sourceSledP.clone().lerp(t.p,a));worldQ(sled,walk?sourceSledQ:sourceSledQ.clone().slerp(t.q,a));for(const [n,b] of rig){const q=standing.get(n);if(q)b.quaternion.copy(sourceBones.get(n)!).slerp(q,a);}}
 else if(state.phase==='approaching'&&state.approach){const walk=state.approach,heading=new T.Quaternion().setFromAxisAngle(v(0,1,0),walk.yaw);worldP(rider,v(walk.x,walk.y,walk.z));worldQ(rider,sourceQ.clone().slerp(heading,smooth(state.phaseTime/.25)));worldP(sled,sourceSledP);worldQ(sled,sourceSledQ);
  for(const [name,b] of rig){const target=walk.moving?actor.recoveryMotion!.sample(name,walk.travel/.95)??standing.get(name):standing.get(name);if(target)b.quaternion.copy(target);}
 }
 else if(state.phase==='mounting'){const a=smooth(state.phaseTime/.45),target=t.p.clone().add(seatedP.clone().applyQuaternion(t.q));worldP(rider,sourceP.clone().lerp(target,a));worldQ(rider,sourceQ.clone().slerp(t.q.clone().multiply(seatedQ),a));worldP(sled,t.p);worldQ(sled,t.q);for(const [n,b] of rig)b.quaternion.copy(sourceBones.get(n)!).slerp(seatedBones.get(n)!,a);}
 else if(state.phase==='pushing'||state.phase==='repositioning'){
 const a=smooth(Math.max(0,state.frame.elapsed-phaseStarted)/.4),target=t.p.clone().addScaledVector(t.forward,-.98);target.y=(route.sampleWorld?.(target.x,target.z)?.y??t.p.y)-.47;
 worldP(sled,t.p);worldQ(sled,t.q);worldP(rider,target);worldQ(rider,t.q);actor.group.updateMatrixWorld(true);
 const fit=pushPose.apply(state.frame.distance,state.frame.speed,t.q,(x,z)=>route.sampleWorld?.(x,z)?.y??null,1.15);
 if(!fit.reachable){worldP(rider,back);worldQ(rider,t.q);for(const [name,b] of rig){const safe=standing.get(name);if(safe)b.quaternion.copy(safe);}actor.group.updateMatrixWorld(true);return;}
 if(a<1){worldP(rider,sourceP.clone().lerp(target,a));worldQ(rider,sourceQ.clone().slerp(t.q,a));for(const [n,b] of rig){const from=sourceBones.get(n);if(from)b.quaternion.slerpQuaternions(from,b.quaternion.clone(),a);}}
 }
 else if(state.phase==='standing'){worldP(sled,state.approach?sourceSledP:t.p);worldQ(sled,state.approach?sourceSledQ:t.q);const a=smooth(Math.max(0,state.frame.elapsed-phaseStarted)/.35);worldP(rider,sourceP.clone().lerp(back,a));worldQ(rider,sourceQ.clone().slerp(t.q,a));for(const [n,b] of rig){const target=standing.get(n);if(target)b.quaternion.copy(sourceBones.get(n)!).slerp(target,a);}}
 for(const [name,b] of rig)b.quaternion.copy(limitRecoveryJoint(name,b.quaternion));
 actor.group.updateMatrixWorld(true);
 }
 function remount(){sled.position.copy(originalSledP);sled.quaternion.copy(originalSledQ);rider.position.copy(seatedP);rider.quaternion.copy(seatedQ);actor.recoverySeated!();phase='';}
 function reset(){rag.reset();sled.position.copy(originalSledP);sled.quaternion.copy(originalSledQ);rider.position.copy(originalRiderP);rider.quaternion.copy(originalRiderQ);actor.recoverySeated!();phase='';}
 function dispose(){reset();rag.dispose();}
 return {begin,crashStep,poseRecovery,remount,reset,dispose,inspect:()=>({rest:rag.restStatus(),observationAttempted,observationAccepted,push:pushPose.inspect()})};
}
