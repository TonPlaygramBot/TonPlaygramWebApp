import {groundedStep,RoyalePresence,RoyalePose} from '../battle-royale/royalePresence.mjs';
import * as T from 'three';
import {ROYALE_CROUCH_DEPTH,ROYALE_CROUCH_SNAP} from '../battle-royale/royaleGroundMotion.mjs';
import {humanoidBoneGroups,solveHumanoidLimb} from './humanoidRig.mjs';
import {advanceRoyaleAuthoredGait,sampleRoyaleAuthoredFoot} from './royaleAuthoredGait.mjs';
import {applyRoyaleAuthoredMotion,applyRoyaleTraversalAccent,royaleCrouchPhase} from './royaleAuthoredMotion.mjs';
import {weaponHandFrame} from './weaponPose.mjs';
import {npcWeaponPose} from '../shared/npcWeaponPose.mjs';
import {sampleHumanoidMotion} from './humanoidMotions.mjs';
import {poseHumanoidHandGrip,solveHumanoidGrip} from './humanoidHands.mjs';
import {cafeNod} from '../shared/cafeConversations.mjs';
import {ambientGlance,ambientIdlePhase,plainCivilianIdle} from './ambientIdle.mjs';

const clamp=T.MathUtils.clamp;
const alreadyReset=()=>{};
const armPitch=new T.Vector3(1,0,0);
const clipNames={idle:/^(idle|standingidle|breathingidle)$/,walk:/^(walk|walking|walkforward)$/,run:/^(run|running|jog|jogging|runforward)$/};
// Correct the blended target before leg IK. Keep the support ankle still in
// world XZ while the pelvis turns. Release its last correction through toe-off
// so the swing never has to catch up a full stance in one frame.
function supportFoot(foot,lock,phase,limit){
  if(phase<.5){
    if(!lock.down)lock.anchor.copy(foot);
    lock.down=true;
    const dx=lock.anchor.x-foot.x,dz=lock.anchor.z-foot.z;
    // Allow the shoe to pivot instead of dragging the knee through a sharp turn.
    const blend=Math.min(1,limit/(Math.hypot(dx,dz)||1));
    lock.x=dx*blend;lock.z=dz*blend;
    foot.x+=lock.x;foot.z+=lock.z;
  }else{
    lock.down=false;
    const release=1-T.MathUtils.smoothstep(phase,.5,.7);
    if(release>0){
      foot.x+=lock.x*release;foot.z+=lock.z*release;
    }else lock.x=lock.z=0;
  }
}
// A procedural civilian faces local +Z. Probe the displayed, locked ankle
// before IK, using the heel and forefoot of the 1.76 m citizen as sole limits.
// A missing triangle is street level. At a vertical kerb rest on the high
// edge instead of pitching the ankle through the full height of the step.
function fitSole(lock,ground,root,dt,snap){
  const scale=root.scale.x,heel=.065*scale,toe=.19*scale;
  const x=Math.sin(root.rotation.y),z=Math.cos(root.rotation.y);
  const p=lock.target;
  const rear=ground(p.x-heel*x,p.z-heel*z);
  const front=ground(p.x+toe*x,p.z+toe*z);
  const slope=clamp((front-rear)/(toe+heel),-.22,.22);
  const lift=Math.max(rear+heel*slope,front-toe*slope);
  const pitch=-Math.atan(slope);
  if(snap){
    lock.lift=lift;lock.pitch=pitch;
  }else{
    lock.lift+=clamp((lift-lock.lift)*(1-Math.exp(-36*dt)),-2*dt,2*dt);
    lock.pitch=T.MathUtils.damp(lock.pitch,pitch,28,dt);
  }
  p.y+=lock.lift;
}

export function locomotionClips(clips){
  const result={};
  for(const kind of ['idle','walk','run'])result[kind]=clips.find(c=>clipNames[kind].test(c.name.toLowerCase().split('|').at(-1).replace(/[^a-z]/g,'')));
  return result;
}

/** Keep authored clips on their own skeleton. Unanimated avatars use measured
 * limb lengths and world-space IK, never guessed local bone rotation axes. */
export class HumanoidAnimation {
  constructor(root,model,clips=[],ambientSeed=0) {
    this.root=root;this.model=model;this.clips=clips;this.mixer=new T.AnimationMixer(model);
    this.motion='';this.action=undefined;this.gait=0;this.locomotion=locomotionClips(clips);this.running=false;
    this.royaleGait=undefined;
    this.ambientSeed=ambientSeed>>>0;this.ambientPhase=ambientIdlePhase(ambientSeed);
    this.walkPhase=(this.ambientSeed%997)/997;
    this.walkStride=1.03+.12*this.walkPhase;this.walkBlend=0;
    this.turnLead=0;this.walkYaw=undefined;
    this.soleAxis=new T.Vector3();this.soleSlope=new T.Quaternion();
    this.shoeRotation=new T.Quaternion();this.shoeParent=new T.Quaternion();
    this.wave=0;this.glanceYaw=0;this.nodPitch=0;this.glanceRotation=new T.Quaternion();
    this.rests=new Map();
    model.traverse(bone=>{if(bone.isBone)this.rests.set(bone,{q:bone.quaternion.clone(),p:bone.position.clone(),s:bone.scale.clone()});});
    root.updateMatrixWorld(true);
    this.rigs=humanoidBoneGroups(model).map(bones=>{
      const point=name=>{const bone=bones.get(name);return bone?root.worldToLocal(bone.getWorldPosition(new T.Vector3())):undefined;};
      const hips=point('hips'),feet=new Map(),hands=new Map(),contacts=new Map();
      for(const side of ['left','right']){
        const foot=point(side+'foot');if(foot){
          feet.set(side,foot);
          contacts.set(side,{anchor:new T.Vector3(),target:new T.Vector3(),down:false,x:0,z:0,lift:0,pitch:0});
        }
        const shoulder=point(side+'arm'),elbow=point(side+'forearm'),hand=point(side+'hand');
        if(shoulder&&elbow&&hand)hands.set(side,{shoulder,length:shoulder.distanceTo(elbow)+elbow.distanceTo(hand)});
      }
      const gripJoints=new Map();
      for(const [side,letter] of [['left','L'],['right','R']]){
        const wrist=bones.get(side+'hand');if(wrist)gripJoints.set(`wrist.${letter}`,{bone:wrist});
        for(const [i,finger] of ['thumb','index','middle','ring','pinky'].entries())for(let segment=1;segment<=3;segment++){
          const bone=bones.get(`${side}hand${finger}${segment}`);if(bone)gripJoints.set(`finger${i+1}-${segment}.${letter}`,{bone});
        }
      }
      const head=bones.get('head');
      const worldToHead=head?.getWorldQuaternion(new T.Quaternion()).invert();
      const rootRotation=root.getWorldQuaternion(new T.Quaternion());
      const glanceAxis=worldToHead?new T.Vector3(0,1,0).applyQuaternion(rootRotation).applyQuaternion(worldToHead):undefined;
      const nodAxis=worldToHead?new T.Vector3(1,0,0).applyQuaternion(rootRotation).applyQuaternion(worldToHead):undefined;
      const chest=bones.get('spine1');
      const worldToChest=chest?.getWorldQuaternion(new T.Quaternion()).invert();
      const chestAxis=chest?new T.Vector3(0,1,0).applyQuaternion(rootRotation).applyQuaternion(worldToChest):undefined;
      const breathAxis=chest?new T.Vector3(1,0,0).applyQuaternion(rootRotation).applyQuaternion(worldToChest):undefined;
      return {bones,hips,feet,contacts,hands,head,glanceAxis,nodAxis,chest,chestAxis,breathAxis,handTargets:new Map(),footTarget:new T.Vector3(),stanceOffset:new T.Vector3(),handTarget:new T.Vector3(),offset:new T.Vector3(),hipTarget:new T.Vector3(),gripJoint:name=>gripJoints.get(name)};
    });
  }

  royaleTravel(dx,dz,heading,dt,snap) {
    if(!this.presence){
      this.presence=new RoyalePresence(this.ambientSeed);
      for(const rig of this.rigs)rig.royale=new RoyalePose(this.root,rig);
    }
    this.presence.travel(dx,dz,heading,dt,snap);
  }

  get royaleStridePhase(){return this.presence?.phase??0;}

  royaleResponse(n,time,snap,calm) {
    return this.presence.response(n,time,snap,calm);
  }

  pedestrianTravel(distance,snap,calm=false) {
    // Preserve travelled distance through pose LOD and per-person height
    // variation. A discontinuity places the actor without a catch-up step.
    this.walkDistance=snap?0:(this.walkDistance??0)+distance/this.root.scale.x;
    this.calm=calm;
    if(snap){
      this.walkBlend=0;this.walkYaw=undefined;this.turnLead=0;this.resetContacts=true;
      for(const rig of this.rigs)rig.handTargets.clear();
    }
  }

  reset(){for(const [bone,rest] of this.rests){bone.quaternion.copy(rest.q);bone.position.copy(rest.p);bone.scale.copy(rest.s);}}

  update(n,time,dt,speed=Math.abs(n.speed||0),royaleCrouch,heldDisplayPose,ground) {
    // Animation LOD accumulates elapsed render time; clipping a 10 Hz update to
    // 100 ms loses every fractional frame and makes distant people slow down.
    // Keep the full accumulated step (the host resets its clock after pauses).
    dt=clamp(Number.isFinite(dt)?dt:0,0,.5);
    speed=clamp(Number.isFinite(speed)?speed:0,0,10);
    const cycle=n.motion==='cycle',legacyCover=n.anim==='cover'||n.anim==='crouch',moving=speed>.12&&!cycle;
    const cover=royaleCrouch===undefined?legacyCover:royaleCrouch>=ROYALE_CROUCH_SNAP;
    // Hysteresis avoids rapid walk/run restarts near the transition speed.
    this.running=moving&&(n.anim==='run'||speed>(this.running?2.6:3.2));
    this.royaleGait=advanceRoyaleAuthoredGait(this.royaleGait,speed,cover,speed>4.5,dt,
      royaleCrouch!==undefined&&n.avatarId==='royale-operator'&&n.health>0&&moving);
    const running=this.running,base=moving?(running?'run':'walk'):'idle';
    const presence=royaleCrouch!==undefined?this.presence:undefined;
    presence?.step(n,speed,time,dt,royaleCrouch);
    const ambient=plainCivilianIdle(n);
    if(ambient){
      const distance=this.walkDistance??dt*speed;
      this.walkPhase=(this.walkPhase+distance/this.walkStride)%1;
      this.walkBlend=T.MathUtils.damp(this.walkBlend,clamp(speed/.8,0,1),14,dt);
    }else this.walkBlend=0;
    if(this.walkDistance!==undefined)this.walkDistance=0;
    this.wave=ambient?T.MathUtils.damp(this.wave,!moving&&n.behavior==='greet-bus'?1:0,10,dt):0;
    this.glanceYaw=ambient?T.MathUtils.damp(this.glanceYaw,moving?0:ambientGlance(this.ambientSeed,time),10,dt):0;
    this.nodPitch=ambient?T.MathUtils.damp(this.nodPitch,!moving&&n.behavior==='chat'?cafeNod(n,time):0,12,dt):0;
    // Aim, reload and hit are upper-body layers; locomotion continues underneath.
    const clip=!cycle&&!cover&&(this.locomotion[base]||(running?this.locomotion.walk:undefined));
    const motion=clip?clip.name:'procedural';
    if(this.motion!==motion){
      if(clip){
        const previous=this.action,phase=previous&&moving?previous.time/previous.getClip().duration:ambient?this.ambientPhase:0;
        previous?.fadeOut(.2);
        this.action=this.mixer.clipAction(clip).reset();
        // Retain the planted foot through walk/run blends instead of resetting
        // both legs to the first frame every time speed crosses a threshold.
        this.action.time=(phase%1)*clip.duration;
        this.action.fadeIn(.2).play();
      }
      else {this.mixer.stopAllAction();this.action=undefined;}
      this.motion=motion;
    }
    // Clear IK/recoil before evaluating clips. Otherwise unkeyed joints retain
    // last frame's weapon pose and animation transitions gradually twist them.
    this.reset();
    if(this.action){
      this.action.setEffectiveTimeScale(moving?clamp(speed/(clip===this.locomotion.run?4.5:1.4),.4,2.2):1);
      this.mixer.update(dt);
    }
    this.gait+=dt*(cycle?7:clamp(speed*3.6,0,13));
    const amount=clamp(speed/4,0,1),stride=moving?.12+amount*.25:0;
    const upright=running?(speed>4.8?'sprint':'jog'):moving?'walk':'idle';
    const low=moving?'crouch':'cover',authored=cover?low:upright;
    const walking=ambient&&!clip&&!running;
    const phase=walking?this.walkPhase:this.gait/(Math.PI*2);
    const support=walking&&dt<=.12&&(this.hadSupport||this.walkBlend>.01);
    const paving=walking&&ground&&dt<=.12;
    const snapPaving=this.resetContacts||!this.hadPaving;
    if(this.resetContacts||(!support&&this.hadSupport)||(!paving&&this.hadPaving)){
      for(const rig of this.rigs)for(const lock of rig.contacts.values()){
        lock.down=false;lock.x=lock.z=lock.lift=lock.pitch=0;
      }
      this.resetContacts=false;
    }
    this.hadSupport=support;
    this.hadPaving=!!paving;
    const supportLimit=(.055+.065*this.walkBlend)*this.root.scale.x;
    const speaking=walking&&!this.calm?this.nodPitch*7:0;
    // Read the displayed turn, including the renderer's heading interpolation.
    // The eyes lead into a corner and settle once the body has caught up.
    const natural=walking&&!this.calm;
    if(!natural||dt>.2){
      this.walkYaw=undefined;this.turnLead=0;
    }else if(dt>0){
      const yaw=this.root.rotation.y;
      const delta=yaw-(this.walkYaw??yaw);
      const rate=Math.atan2(Math.sin(delta),Math.cos(delta))/dt;
      this.turnLead=T.MathUtils.damp(this.turnLead,clamp(rate*.09,-.32,.32),12,dt);
      this.walkYaw=yaw;
    }
    const restWeight=natural?1-this.walkBlend:0;
    const idleTime=time/2.5+this.ambientPhase;
    const idlePhase=this.ambientPhase*2*Math.PI;
    const breath=restWeight>.001 ? .021*restWeight*Math.sin(time*(1.45+.35*this.ambientPhase)+idlePhase) : 0;
    const shift=restWeight>.001 ? .012*restWeight*Math.sin(time*.86+idlePhase) : 0;
    const shoulderSwing=natural ? .105*Math.cos(phase*2*Math.PI)*this.walkBlend : 0;
    const recoil=clamp(1-(time-(n.firedAt??-10))/.18,0,1),reload=n.anim==='reload';
    const grips=n.weapon?(heldDisplayPose??npcWeaponPose(n)):undefined;
    for(const rig of this.rigs){
      if(heldDisplayPose?.authored)applyRoyaleAuthoredMotion(this.root,rig.bones,heldDisplayPose.authored);
      if(royaleCrouch!==undefined&&n.avatarId==='royale-operator'&&cover&&!moving&&n.health>0)
        applyRoyaleTraversalAccent(this.root,rig.bones,'crouch',royaleCrouchPhase(time),royaleCrouch);
      // Counter the rhythmic shoulder swing so a straight walk keeps a
      // steady gaze. Share deliberate turns between the chest and head.
      const gaze=this.glanceYaw+.72*this.turnLead-(rig.chest ? .8*shoulderSwing : 0);
      if(rig.head&&Math.abs(gaze)>1e-5){
        rig.head.quaternion.multiply(this.glanceRotation.setFromAxisAngle(rig.glanceAxis,gaze));
      }
      const nod=this.nodPitch-(rig.chest ? .75*breath : 0);
      if(rig.head&&Math.abs(nod)>1e-5){
        rig.head.quaternion.multiply(this.glanceRotation.setFromAxisAngle(rig.nodAxis,nod));
      }
      if(clip&&rig.hips){
        // Root motion belongs to the simulation, not to an imported walk track.
        const hips=rig.bones.get('hips'),at=this.root.worldToLocal(hips.getWorldPosition(rig.hipTarget));
        at.x=rig.hips.x;at.z=rig.hips.z;
        hips.position.copy(hips.parent.worldToLocal(this.root.localToWorld(at)));
      }
      if(presence)rig.royale.upper(presence,!!clip,grips?.opponent);
      // Prepare both support targets first. Raising the pelvis by the lower
      // sole keeps the downhill leg in reach and lets the other knee bend.
      let bodyRise=0;
      if(walking){
        let lower=Infinity;
        for(const [side,lock] of rig.contacts){
          const rest=rig.feet.get(side),foot=lock.target.copy(rest);
          const step=(phase+(side==='left'?0:.5))%1;
          const offset=rig.offset;
          sampleHumanoidMotion('walk',phase,side+'foot',offset,true);
          foot.x+=offset.x*.35*this.walkBlend;
          foot.y+=Math.max(0,offset.y-.036)*.8*this.walkBlend;
          foot.z+=groundedStep(step,.5)*this.walkStride*this.walkBlend;
          lock.plant=1-T.MathUtils.smoothstep(foot.y-rest.y,0,.14);
          this.root.localToWorld(foot);
          if(support)supportFoot(foot,lock,step,supportLimit);
          if(paving)fitSole(lock,ground,this.root,dt,snapPaving);
          lower=Math.min(lower,lock.lift);
        }
        if(rig.hips&&Number.isFinite(lower))bodyRise=lower/this.root.scale.y;
      }
      if(walking&&rig.hips){
        const hip=rig.bones.get('hips'),p=rig.hipTarget.copy(rig.hips);
        // Settle the pelvis at heel strike to keep both shoes in reach.
        p.y+=bodyRise;
        p.y-=(.039+.021*Math.cos(phase*4*Math.PI))*this.walkBlend+.004*restWeight;
        p.x+=.014*Math.sin(phase*2*Math.PI)*this.walkBlend+shift;
        hip.position.copy(hip.parent.worldToLocal(this.root.localToWorld(p)));
        if(rig.chest&&!this.calm){
          const turn=shoulderSwing+.28*this.turnLead+(n.cafeReply?-.14:.14)*speaking;
          rig.chest.quaternion.multiply(this.glanceRotation.setFromAxisAngle(rig.chestAxis,turn));
          if(breath)rig.chest.quaternion.multiply(this.glanceRotation.setFromAxisAngle(rig.breathAxis,breath));
        }
      }
      // Independent foot controls in the Operator GLB already have tracks.
      // Re-solving them as children of the shins stretches the shoe mesh.
      if(!clip||(!presence&&this.royaleGait))for(const side of ['left','right']){
        const rest=rig.feet.get(side);if(!rest)continue;
        const foot=rig.footTarget.copy(rest),offset=rig.offset,animatedFoot=clip?rig.bones.get(side+'foot'):undefined;
        if(presence){
          rig.royale.foot(presence,side,rest,foot,ROYALE_CROUCH_DEPTH*royaleCrouch);
          continue;
        }
        const sole=walking&&rig.contacts.get(side);
        if(animatedFoot)this.root.worldToLocal(animatedFoot.getWorldPosition(foot));
        else if(sole)foot.copy(sole.target);
        else if(cycle){const pedal=this.gait+(side==='left'?0:Math.PI);foot.y+=.42+Math.cos(pedal)*.12;foot.z+=.25+Math.sin(pedal)*.14;}
        else if(moving||cover){
          offset.set(0,0,0);
          if(royaleCrouch!==undefined&&cover){
            sampleHumanoidMotion(upright,phase,side+'foot',offset,true);
            rig.stanceOffset.set(0,0,0);
            sampleHumanoidMotion(low,phase,side+'foot',rig.stanceOffset,true);
            offset.lerp(rig.stanceOffset,royaleCrouch);
          }else sampleHumanoidMotion(authored,phase,side+'foot',offset,true);
          // Scale stride to the target gait, retaining the authored heel lift.
          foot.x+=offset.x*.35;foot.y+=Math.max(0,offset.y)*.8;foot.z+=offset.z*(running?.65:.85);
        }
        if(cover)foot.y+=ROYALE_CROUCH_DEPTH*(royaleCrouch??1);
        if(this.royaleGait){
          const layered=sampleRoyaleAuthoredFoot(this.royaleGait,side,0,1,rig.stanceOffset).add(rest);
          if(cover)layered.y+=ROYALE_CROUCH_DEPTH*(royaleCrouch??1);
          foot.lerp(layered,.7*this.royaleGait.weight);
        }
        // Leg IK rotates the shin. Keep the sole level at contact, fading
        // out that correction as the free heel swings up.
        const shoe=walking&&rig.bones.get(side+'foot');
        const plant=shoe?sole.plant:0;
        if(plant){
          shoe.getWorldQuaternion(this.shoeRotation);
          if(sole.pitch){
            const yaw=this.root.rotation.y;
            this.soleAxis.set(Math.cos(yaw),0,-Math.sin(yaw));
            this.shoeRotation.premultiply(this.soleSlope.setFromAxisAngle(this.soleAxis,sole.pitch));
          }
        }
        if(!sole)this.root.localToWorld(foot);
        solveHumanoidLimb(this.root,rig.bones,side,foot,true);
        if(plant){
          shoe.parent.getWorldQuaternion(this.shoeParent).invert();
          shoe.quaternion.slerp(this.shoeParent.multiply(this.shoeRotation),plant);
        }
      }
      // Native walk clips retain their authored arm swing unless a deliberate
      // gameplay action owns the hands. Procedural rigs keep relaxed elbows.
      if(clip&&!grips&&!cycle&&this.wave<.002&&!['fight','punch','hit'].includes(n.anim))continue;
      for(const side of ['left','right']){
        if(clip&&this.wave>=.002&&side==='left')continue;
        const arm=rig.hands.get(side);if(!arm)continue;
        const swing=this.gait+(side==='left'?Math.PI:0),hand=rig.handTarget.copy(arm.shoulder);
        hand.y-=arm.length*.92;hand.z+=.06+Math.sin(swing)*stride*.7;
        hand.x+=(side==='left'?1:-1)*.025;
        if(walking&&this.walkBlend<.999){
          // The authors recorded standing and walking with different arm
          // positions. Match the pelvis fade through starts and blocked stops.
          sampleHumanoidMotion('idle',idleTime,side+'hand',hand);
          hand.x+=shift;
          if(this.walkBlend>.001){
            sampleHumanoidMotion('walk',phase,side+'hand',rig.offset);
            hand.lerp(rig.offset,this.walkBlend);
          }
        }else sampleHumanoidMotion(authored,moving?phase:time/2.5+(ambient?this.ambientPhase:0),side+'hand',hand);
        // Source jogging shoulders rotate with its torso. Retain that stride
        // without pushing narrower target forearms sideways away from the body.
        if(running&&!grips)hand.x=arm.shoulder.x+(side==='left'?1:-1)*.035;
        if(presence&&!grips)rig.royale.hand(presence,side,arm,hand);
        if(presence&&grips?.opponent) {
          // The prop has already been blended. Adding the generic wrist
          // filter, recoil or idle reload a second time makes hands lag.
          const g=grips[side];
          if(!this.gripFrames||this.gripFrames.id!==n.weapon){
            // Third-person palms wrap from behind, rather than pointing
            // the knuckles up past the slide as in the camera-space rig.
            const left=weaponHandFrame(n.weapon,'left'),right=weaponHandFrame(n.weapon,'right');
            right.along={x:0,y:.33,z:.94};
            if(grips.opponent.sidearm)left.along={x:0,y:.28,z:.96};
            this.gripFrames={id:n.weapon,left,right};
          }
          const frame=this.gripFrames[side];
          const along=rig.offset.copy(frame.along),normal=rig.stanceOffset.copy(frame.normal);
          const rotation=this.glanceRotation.setFromAxisAngle(armPitch,-grips.pitch);
          along.applyQuaternion(rotation).transformDirection(this.root.matrixWorld);
          normal.applyQuaternion(rotation).transformDirection(this.root.matrixWorld);
          const grip=side==='left'?frame.curl*(1-.66*grips.opponent.reload):frame.curl;
          hand.copy(g);
          rig.handTargets.get(side)?.copy(hand);
          this.root.localToWorld(hand);
          if(!solveHumanoidGrip(this.root,rig.bones,side,hand,along,normal,grip))
            solveHumanoidLimb(this.root,rig.bones,side,hand);
          continue;
        }
        if(grips){const g=side==='left'?grips.left:grips.right;hand.set(g.x,g.y,g.z-recoil*.035);if(reload&&side==='left'){hand.y-=.12;hand.z-=Math.sin(time*7)*.06;}}
        else if(cycle)hand.set(side==='left'?.2:-.2,1.08,.48);
        else if(n.anim==='fight'||n.anim==='punch'){
          const attack=Math.max(0,time-(n.defenseStartedAt??0))%1.8;
          sampleHumanoidMotion(attack<.9?'jab':'cross',(attack%.9)/.9,side+'hand',hand);
        }else if(n.anim==='hit')sampleHumanoidMotion('hit',clamp((time-((n.hitUntil??time+.38)-.38))/.38,0,.999),side+'hand',hand);
        if(speaking>.001&&side===(n.cafeReply?'left':'right')){
          // Alternate speaker and listener on the conversation's existing
          // nod timing. Ease the gesturing wrist forward from the elbow.
          rig.offset.set(side==='left'?.06:-.06,-.29,.72);
          hand.lerp(rig.offset.multiplyScalar(arm.length).add(arm.shoulder),speaking);
        }
        if(this.wave>=.002&&side==='right'){
          const w=this.wave;
          hand.x+=(arm.shoulder.x+arm.length*(-.16+.19*Math.sin(time*10))-hand.x)*w;
          hand.y+=(arm.shoulder.y+arm.length*.62-hand.y)*w;
          hand.z+=(arm.shoulder.z+arm.length*.44-hand.z)*w;
        }
        hand.y+=bodyRise;
        const previous=rig.handTargets.get(side);
        if(previous){
          if(dt>0||!walking)previous.lerp(hand,dt?1-Math.exp(-dt*22):1);
          hand.copy(previous);
        }
        else rig.handTargets.set(side,hand.clone());
        solveHumanoidLimb(this.root,rig.bones,side,this.root.localToWorld(hand));
        if(grips)poseHumanoidHandGrip(this.root,rig.gripJoint,alreadyReset,side==='left'?'L':'R',grips.pitch,1);
      }
    }
    if(presence?.pending){
      for(const rig of this.rigs)rig.royale.response(presence);
      presence.pending=presence.active;
    }
  }

  dispose(){for(const rig of this.rigs)rig.royale?.dispose();this.mixer.stopAllAction();this.mixer.uncacheRoot(this.model);}
}
