import {Quaternion, Vector3, MathUtils} from 'three';
import {approachRun,TuriTraversalPose} from './turiTraversalPose.mjs';
import {solveHumanoidLimb} from './humanoidRig.mjs';
import samples from './turiJumpSamples.mjs';

const clamp = value => MathUtils.clamp(value,0,1);
const smooth = t => clamp(t)**2*(3-2*clamp(t));
const stable = samples.land.frames.at(-1);
const up=new Vector3(0,1,0);

// Heel, ball and toe extrema from both the original Walk and the Royale
// stride after leg IK. Indices only apply to the verified Hija mesh.
const walkSupport={
  left:[89842,89872,90147,90160,90163,90164,90539,90568,90569,90571,90572,90592,90594,90779,90781,90783,90800,90802,91144,91153,91350],
  right:[67592,67620,68678,68923,69187,69188,69202,69205,69413,69414,69429,69432,69433,69602,69603,69631,69633,69634,69900,69902,69977]
};

// Carrying turns the upper body separately from travel. Strafe and
// backpedal can put the outside tread below the ordinary Walk samples.
const carrySupport={
  left:[...walkSupport.left,88886,89223,89256,89621,90776,90950,90951,90952,91289,91465,91489,91677,91678,91679,91706,91708,91878,91880],
  right:[...walkSupport.right,67234,67236,67594,68835,68836,68837,69098,69102,69103,69128,69131,69362,69364,69365,69375,69571,69572,69755,69756,69758,69863,69928,69949,69959,69997,70078,70084,70106]
};

// Lowest vertices of each Hija boot across the stationary scan, including
// the transition from landing. Only used after the exact skin check below.
const idleSupport={
  left:[89219,89872,89951,90164,90573,90592],
  right:[67264,67594,67619,67916,67987,68923,69098,69101,69362,69364,69365,69375,69572,69602,69603,69758,69759,69781,69876]
};

const TURI_BOOT_SUPPORT=Object.freeze([67264,67594,67916,68678,68923,68947,69186,69187,69188,69202,69205,69365,69375,69413,69433,69602,69603,69756,69874,69902,69957,69978,70078,89842,89872,90160,90163,90164,90539,90568,90572,90573,90592,90594,90783,90800,90802,91153,91490]);
function canonicalBootMesh(root){
  let chosen;
  root.traverse(mesh=>{
    if(chosen||!mesh.isSkinnedMesh||mesh.skeleton?.bones.length!==66||mesh.geometry?.attributes?.position?.count!==105634)return;
    const words=new Float32Array(1),bits=new Uint32Array(words.buffer);let h=2166136261>>>0;
    const add=v=>{words[0]=v;h=Math.imul(h^bits[0],16777619)>>>0;};
    for(const key of ['position','skinIndex','skinWeight']){
      const a=mesh.geometry.attributes[key];if(!a||a.count!==105634||typeof a.getComponent!=='function')return;
      for(let i=0;i<a.count;i++)for(let c=0;c<a.itemSize;c++)add(a.getComponent(i,c));
    }
    for(const m of mesh.skeleton.boneInverses)for(const v of m.elements)add(v);
    if(h===0xce3cb75e)chosen=mesh;
  });
  return chosen;
}


export function sampleJumpFoot(phase,progress,side,out) {
  const clip=samples[phase];
  if(!clip||!Number.isFinite(progress))return false;
  const frame=clamp(progress)*(clip.frames.length-1),n=Math.floor(frame),mix=frame-n;
  const a=clip.frames[n],b=clip.frames[Math.min(n+1,clip.frames.length-1)];
  const off=side==='left'?0:3;
  const axis=i=>MathUtils.lerp(a[off+i],b[off+i],mix)-stable[off+i];
  out.set(axis(0)*.55,axis(1)*.8,axis(2)*.62).clampLength(0,.4);
  return true;
}

/** Takes the existing grounded state as truth, never writes to the simulation. */
export class JumpPresentationClock {
  constructor(){this.reset();}
  reset(){this.seenGround=false;this.air=0;this.land=Infinity;this.speed=0;this.run=0;this.launch=false;this.descent=0;}
  update(grounded,vy,dt,speed=0){
    const elapsed=Number.isFinite(dt)?Math.max(0,dt):0;
    if(!Number.isFinite(vy))vy=0;
    if(grounded){
      this.seenGround=true;
      this.speed=Number.isFinite(speed)?speed:0;
      this.land=this.air>.065?0:this.land+elapsed;
      this.air=0;
      const time=this.land/(.25-.08*this.run);
      if(time>=1)return null;
      // The motor zeroes vy on contact. Use the observed descent and the
      // existing landing fade, so a step down barely flexes the knees.
      const flex=.165*smooth(time/.46)*MathUtils.smoothstep(this.descent,1.35,6.5);
      return {kind:'land',time,weight:1-smooth(time),extend:1,flex};
    }
    if(!this.seenGround)return null;
    if(!this.air){
      this.launch=vy>0;
      this.run=this.launch?approachRun(this.speed):0;
      this.descent=0;
    }
    if(elapsed>0)this.descent=Math.max(this.descent,-vy);
    this.land=Infinity;this.air+=elapsed;
    const weight=smooth(this.air/(.14-.045*this.run));
    const rise=this.air/(.15-.03*this.run);
    if(this.launch&&rise<1&&vy>0)return {kind:'takeoff',time:.46+.54*rise,weight,extend:0};
    // Reach for the ground before contact, using measured descent rather than
    // assuming that the launch and landing surfaces have the same elevation.
    return {kind:'air',time:clamp(.28-vy*.07),weight,extend:this.launch?MathUtils.smoothstep(-vy,1.4,5.5):1};
  }
}

export class TuriJumpPresentation {
  constructor(root,bones,restFeet){
    this.clock=new JumpPresentationClock();
    this.bootMesh=canonicalBootMesh(root);this.bootPoint=new Vector3();
    this.pose=new TuriTraversalPose(root,bones);
    this.goals=new Map(restFeet);
    this.offset=new Vector3();this.target=new Vector3();this.airStart=new Vector3();
    this.hinge=new Vector3();this.parent=new Quaternion();this.rotation=new Quaternion();
    this.ankleStart=new Quaternion();this.toeStart=new Quaternion();
    this.lastStep=[];
    for(const side of this.goals.keys())for(const part of ['upleg','leg','foot']){
      const joint=bones.get(side+part);
      if(joint)this.lastStep.push({joint,previous:joint.quaternion.clone()});
    }
    // The run clip curls the toes even while the ankle is held by IK.
    // Read the boot's neutral toe rotation from the skin, since the jump
    // module can finish loading in the middle of an animated stride.
    this.toes=[];
    if(this.bootMesh){
      const {bones:joints,boneInverses}=this.bootMesh.skeleton;
      for(const side of this.goals.keys()){
        const foot=bones.get(side+'foot'),toe=bones.get(side+'toebase');
        const ankleInverse=boneInverses[joints.indexOf(foot)],toeInverse=boneInverses[joints.indexOf(toe)];
        if(!ankleInverse||!toeInverse||toe.parent!==foot)continue;
        const neutral=new Quaternion().setFromRotationMatrix(ankleInverse).normalize()
          .multiply(new Quaternion().setFromRotationMatrix(toeInverse).normalize().invert());
        this.toes.push({side,foot,toe,neutral});
      }
    }
    this.lead=this.approach='right';
  }
  // After IK the stride still carries the donor clip's ankle pitch. Limit
  // its swing close to the ground using the canonical boot's lever length.
  // Reorient the foot in world space, leaving the knee and ankle in place.
  rollFeet(floor,speed){
    const root=this.pose.root;
    for(const {side,foot,toe,neutral} of this.toes){
      const sole=this.pose.soles.get(side);
      const above=foot.getWorldPosition(this.target).y-floor;
      if(!sole||above>=.32)continue;
      const level=root.getWorldQuaternion(this.rotation).multiply(sole);
      const current=foot.getWorldQuaternion(this.parent);
      const angle=current.angleTo(level);
      // Calibrated on Hija in metres. The sole sits 15 cm below the
      // ankle and the toe has about 15 cm of forward reach.
      const limit=Math.max(0,above-.15)/.15;
      const weight=smooth((speed-3.1)/1.2)*(1-smooth((above-.245)/.075));
      if(angle>limit){
        current.slerp(level,weight*(1-limit/angle));
        foot.quaternion.multiplyQuaternions(foot.parent.getWorldQuaternion(this.rotation).invert(),current);
      }
      toe.quaternion.slerp(neutral,weight);
    }
  }
  bootDepth(indices,floor){
    let min=Infinity;
    for(const i of indices){
      this.bootMesh.getVertexPosition(i,this.bootPoint).applyMatrix4(this.bootMesh.matrixWorld);
      min=Math.min(min,this.bootPoint.y);
    }
    return floor+.001-min;
  }
  walkFeet(floor,weight,support=walkSupport){
    if(!this.bootMesh||weight<=0)return;
    this.pose.root.updateMatrixWorld(true);
    for(const {side,foot,toe,neutral} of this.toes){
      const sole=this.pose.soles.get(side);
      if(!sole||foot.getWorldPosition(this.target).y-floor>.31)continue;
      let depth=this.bootDepth(support[side],floor);
      if(!(depth>0))continue;
      // Tilt the sole normal towards world up without twisting the boot
      // or moving the ankle, knee or hip from the authored stride.
      const current=foot.getWorldQuaternion(this.parent);
      this.hinge.copy(up).applyQuaternion(this.rotation.copy(sole).invert().premultiply(current));
      const level=this.rotation.setFromUnitVectors(this.hinge,up).multiply(current);
      level.premultiply(foot.parent.getWorldQuaternion(this.parent).invert());
      this.ankleStart.copy(foot.quaternion);
      this.toeStart.copy(toe.quaternion);
      // Find just enough rotation to clear the ground. The lowest vertex
      // changes as the toe unrolls, so recheck the skin at each trial.
      let low=0,high=1,clearance=0;
      for(let i=0;i<5;i++){
        const mid=(low+high)*.5;
        foot.quaternion.slerpQuaternions(this.ankleStart,level,mid);
        toe.quaternion.slerpQuaternions(this.toeStart,neutral,mid);
        foot.updateWorldMatrix(false,true);
        const d=this.bootDepth(support[side],floor);
        if(d>0){low=mid;depth=d;}
        else {high=mid;clearance=-d;}
      }
      const blend=weight*MathUtils.lerp(low,high,depth/(depth+clearance));
      foot.quaternion.slerpQuaternions(this.ankleStart,level,blend);
      toe.quaternion.slerpQuaternions(this.toeStart,neutral,blend);
    }
  }
  settleFeet(floor,weight){
    if(!this.bootMesh||weight<=0)return;
    // Relax the toe curl as the Idle clip takes over. Measure each sole
    // separately since the back heel lifts during the over-shoulder scan.
    for(const {toe,neutral} of this.toes)toe.quaternion.slerp(neutral,.55*weight);
    const root=this.pose.root;
    root.updateMatrixWorld(true);
    for(const {side,foot} of this.toes){
      const lift=weight*MathUtils.clamp(this.bootDepth(idleSupport[side],floor),-.006,.016);
      if(Math.abs(lift)<1e-6||!Number.isFinite(lift))continue;
      // Keep the horizontal contact, boot angle and live knee direction.
      // The root, hips and camera remain on the original clip.
      foot.getWorldPosition(this.target).y+=lift;
      foot.getWorldQuaternion(this.rotation);
      if(solveHumanoidLimb(root,this.pose.bones,side,this.target,true,true)){
        foot.quaternion.multiplyQuaternions(foot.parent.getWorldQuaternion(this.parent).invert(),this.rotation).normalize();
      }
    }
  }
  rememberStride(floor,speed,idleWeight,walkWeight,carrying=false){
    if(Number.isFinite(floor)){
      if(carrying){
        // During the initial Idle fade the ankle itself can be too low.
        // Once moving, preserve the redirected shin and correct only the
        // roll of the boot that touches the surface, at any clip speed.
        if(idleWeight>0)this.settleFeet(floor,1);
        this.walkFeet(floor,1,carrySupport);
      }else{
        if(speed>3.1)this.rollFeet(floor,speed);
        else if(idleWeight>0)this.settleFeet(floor,MathUtils.smoothstep(idleWeight,.35,1));
        if(walkWeight>0)this.walkFeet(floor,walkWeight);
      }
    }
    for(const {joint,previous} of this.lastStep)previous.copy(joint.quaternion);
    this.approach=this.pose.leadingFoot();
  }
  absorb(joint,angle){
    const bone=this.pose.bones.get(joint);
    if(!bone?.parent)return;
    this.hinge.set(1,0,0).applyQuaternion(this.pose.root.getWorldQuaternion(this.rotation))
      .applyQuaternion(bone.parent.getWorldQuaternion(this.parent).invert());
    bone.quaternion.premultiply(this.rotation.setFromAxisAngle(this.hinge,angle)).normalize();
  }
  update(enabled,grounded,vy,dt,speed=0,strideFloor,idleWeight=0,walking=false,carrying=false){
    if(!enabled){this.clock.reset();return;}
    if(!grounded&&!this.clock.air)this.lead=this.approach;
    const motion=this.clock.update(grounded,vy,dt,speed);
    if(this.goals.size!==2||this.lastStep.length!==6)return;
    if(!motion){
      // Depth is measured on the already blended stride. Scaling it by the
      // Walk clip weight again would let the toe sink through a stop.
      if(grounded)this.rememberStride(strideFloor,speed,idleWeight,walking?1:0,carrying);
      return;
    }
    if(!grounded&&motion.weight<1){
      // Leave the actual stride, including the trailing heel. The procedural
      // fallback has already started to pull both legs towards its rest pose.
      for(const {joint,previous} of this.lastStep)joint.quaternion.copy(previous);
    }
    const run=this.clock.run;
    // Only the free third-person rig provides its visual floor. The motor,
    // camera and collision capsule never move with this compression.
    const standingY=carrying?undefined:strideFloor;
    const flex=grounded&&Number.isFinite(standingY)?motion.flex:0;
    // Hold the support through the first part of compression. Otherwise
    // the outgoing stride lifts the ankle while the pelvis is still falling.
    // The same weighted drop drives both boots and the subsequent release.
    const contact=grounded&&Number.isFinite(standingY)&&this.bootMesh&&this.clock.descent>1.35;
    const weight=contact?1-smooth((motion.time-.4)/.6):motion.weight;
    const lift=contact&&weight>0?flex*motion.weight/weight:flex;
    if(contact)for(const {toe,neutral} of this.toes)toe.quaternion.slerp(neutral,weight);
    for(const [side,rest] of this.goals){
      const lead=side===this.lead;
      const donor=lead?'right':'left';
      if(!sampleJumpFoot(motion.kind,motion.time,donor,this.offset))continue;
      if(motion.kind==='takeoff'&&motion.time>.78){
        sampleJumpFoot('air',0,donor,this.airStart);
        this.offset.lerp(this.airStart,smooth((motion.time-.78)/.22));
      }
      const sign=side==='left'?1:-1;
      const offset=this.offset;
      if(this.lead==='left')offset.x*=-1;
      const swing=1-motion.extend;
      const landing=grounded?1-smooth(motion.time):1;
      // The landing donor measures feet relative to a dropping pelvis. Its
      // common vertical excursion is compression, not a second airborne hop.
      // Keep the support foot planted while the trailing heel rolls down.
      const compression=grounded?Math.max(0,offset.y):0;
      const stride=lead ? .095+.085*run : -.07-.10*run;
      const contactY=lead?0:run*.07*landing;
      const tuck=offset.y*(.74+.45*run)+(lead ? .10*run : 0);
      this.target.set(
        rest.x+offset.x*.65*swing-sign*run*.025,
        // Compensate for the weighted drop exactly once as the knees fold.
        rest.y+MathUtils.lerp(contactY,tuck,swing)+lift,
        rest.z+MathUtils.lerp(stride*landing-(lead?compression*.09:0),offset.z*(.78+.62*run),swing)
      );
      const pitch=lead ? .09*swing : MathUtils.lerp(.25*run*landing,.34+.25*run,swing);
      this.pose.solve(side,true,this.target,weight,pitch);
    }
    if(flex>0){
      // Blending the joint angles follows an arc. Measure the available
      // clearance after IK so the support boot never sinks with the pelvis.
      const root=this.pose.root,foot=this.pose.bones.get(this.lead+'foot');
      const clearance=root.worldToLocal(foot.getWorldPosition(this.target)).y-this.goals.get(this.lead).y;
      let drop=MathUtils.clamp(clearance,0,flex*motion.weight);
      // Limit the visual drop to the clearance of the actual skinned soles.
      // A fixed cap here leaves the boots floating above the pavement.
      if(this.bootMesh){
        root.updateMatrixWorld(true);this.bootMesh.skeleton.update();let min=Infinity;
        for(const i of TURI_BOOT_SUPPORT){
          this.bootMesh.getVertexPosition(i,this.bootPoint).applyMatrix4(this.bootMesh.matrixWorld);
          min=Math.min(min,this.bootPoint.y);
        }
        // A curling toe may already be below the floor before the visual
        // drop. Permit up to 1 cm of upward correction during release,
        // tapering back to the underlying clip before the handoff.
        const correction=.01*(1-smooth((motion.time-.86)/.14));
        if(Number.isFinite(min))drop=Math.min(drop,Math.max(-correction,min-standingY-.001));
      }
      root.position.y=standingY-drop;
      this.absorb('spine',1.2*drop);
      this.absorb('neck',-.78*drop);
    }
    if(grounded){
      const release=smooth((motion.time-.8)/.12);
      this.rememberStride(standingY,speed,idleWeight*release,walking?release:0);
    }
  }
}
