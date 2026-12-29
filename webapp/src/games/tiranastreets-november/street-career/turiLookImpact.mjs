import {MathUtils,Quaternion,Vector3} from 'three';
import {sampleHumanoidMotion} from './humanoidMotions.mjs';
import {TuriFall,fallSeconds} from './turiFall.mjs';
import {createTuriPosture} from './turiPosture.mjs';

const Y=new Vector3(0,1,0);
const X=new Vector3(1,0,0);
const REACTION_SECONDS=.36;
const LOOK_LIMIT=.92;
const HEAD_MATERIAL='Turi multi-view head';

export function usesTuriLookImpact(root) {
  let turi=false;
  root.traverse(mesh=>{
    if (mesh.isSkinnedMesh && [mesh.material].flat().some(material=>material?.name===HEAD_MATERIAL)) turi=true;
  });
  return turi;
}

/** Add a view-facing glance and a received-impact beat after the authored
 * locomotion mixer. Never use animation to change camera, movement or hits. */
export class TuriLookImpact {
  constructor(root,bones) {
    this.root=root;
    this.posture=createTuriPosture(root);
    this.neck=bones.get('neck');
    this.head=bones.get('head');
    const front=bones.get('headfront');
    if(this.head && front?.parent===this.head) this.faceAxis=front.position;
    else if(this.head && root.userData.careerCharacter){
      // These fitted GLBs lack Turi's headfront marker. Record their +Z
      // facing in the head's *bind* frame once, before the first mixer step.
      this.faceAxis=new Vector3(0,0,1).applyQuaternion(root.getWorldQuaternion(new Quaternion()))
        .applyQuaternion(this.head.getWorldQuaternion(new Quaternion()).invert());
    }
    this.chest=bones.get('spine2')||bones.get('spine1');
    this.look=0;
    this.pitch=0;
    this.pitchAxis=new Vector3();
    this.rootBasis=new Quaternion();
    this.inverseParent=new Quaternion();
    this.offset=new Quaternion();
    this.axis=new Vector3();
    this.hitSample=new Vector3();
    this.hitStart=new Vector3();
    this.fall=new TuriFall(root,bones);
    this.hitAt=this.recoveredAt=-Infinity;
    sampleHumanoidMotion('hit',0,'righthand',this.hitStart);
  }

  add(bone,axis,angle) {
    if(!bone?.parent||Math.abs(angle)<1e-5)return;
    // The clip may have twisted the limb. Express avatar-space axes in the
    // bone parent's current space instead of assuming glTF local Euler axes.
    bone.parent.getWorldQuaternion(this.inverseParent).invert();
    this.axis.copy(axis).applyQuaternion(this.rootBasis).applyQuaternion(this.inverseParent);
    bone.quaternion.premultiply(this.offset.setFromAxisAngle(this.axis,angle));
  }

  tilt() {
    // The idle clip looks over either shoulder. Pitch across the face's
    // actual lateral axis so looking up during that scan never rolls the head.
    this.head.getWorldQuaternion(this.offset);
    const front=this.pitchAxis.copy(this.faceAxis).applyQuaternion(this.offset)
      .applyQuaternion(this.inverseParent.copy(this.rootBasis).invert()).normalize();
    const level=Math.hypot(front.x,front.z);
    if(level<1e-5)return;
    const elevation=Math.atan2(front.y,level);
    const amount=MathUtils.clamp(this.pitch,Math.min(0,-.56-elevation),Math.max(0,.52-elevation));
    this.pitchAxis.set(-front.z/level,0,front.x/level);
    this.add(this.neck,this.pitchAxis,amount*.34);
    this.add(this.head,this.pitchAxis,amount*.66);
  }

  update({enabled,glanceOnly=false,bodyYaw,lookYaw,lookPitch,time,lastDamage,dt,gesture,
          health,onFoot,groundY,replayImpactAge}) {
    if(Number.isFinite(health)){
      const previous=time<this.time ? undefined : this.health;
      this.health=health;
      if(time<this.time || !onFoot){
        this.fellAt=undefined;
        this.hitAt=this.recoveredAt=-Infinity;
      }
      this.time=time;
      if(health<=0){
        this.look=this.pitch=0;
        if(onFoot){
          // A paused result may be the only frame the player ever sees.
          // Replay uses the recorded tail even while simulation time stops.
          this.fellAt??=dt>0 ? time : time-fallSeconds;
          this.fall.apply(replayImpactAge ?? time-this.fellAt,groundY);
        }
        return;
      }
      this.fellAt=undefined;
      if(previous<=0 && Number.isFinite(lastDamage)){
        // Free roam writes a fresh lastDamage on respawn. Don't replay a
        // hit at the new location or carry over the old collapse.
        this.recoveredAt=time;
        this.hitAt=-Infinity;
      }else if(onFoot && health<previous && time-this.hitAt>=REACTION_SECONDS){
        // Royale can change health without a corresponding lastDamage.
        this.hitAt=time;
      }
    }
    if(!enabled || !this.head) { this.look=this.pitch=0; return; }
    const delta=lookYaw-bodyYaw;
    let requested=Number.isFinite(delta)?Math.atan2(Math.sin(delta),Math.cos(delta)):0;
    // A backward stride can straddle the ±π seam for several frames.
    // Keep the chosen shoulder until the view moves clearly past it.
    if(Math.abs(requested)>Math.PI-.18 && requested*this.look<0)requested=-requested;
    const elapsed=MathUtils.clamp(Number.isFinite(dt)?dt:0,0,.1);
    const hitAt=Math.max(this.hitAt,lastDamage??-Infinity);
    const age=hitAt>this.recoveredAt ? time-hitAt : Infinity;
    const recovery=!glanceOnly ? 1-MathUtils.smoothstep(time-this.recoveredAt,0,.42) : 0;
    let impact=0;
    if(age>0 && age<REACTION_SECONDS && (!glanceOnly || hitAt===this.hitAt)) {
      // Retain the authored motion's early accent; taper its tail to avoid
      // replacing the locomotion pose at the end of the short reaction.
      const phase=age/REACTION_SECONDS;
      sampleHumanoidMotion('hit',phase,'righthand',this.hitSample);
      const authored=MathUtils.clamp(this.hitSample.distanceTo(this.hitStart)/.085,0,1);
      impact=authored*(1-MathUtils.smoothstep(phase,.28,1));
    }
    const phase=gesture?.phase;
    // The game already animates the hand. Let its upper body follow the same
    // visual timeline without altering the action, camera, or contact.
    const accent=!glanceOnly && Number.isFinite(phase)
      ? MathUtils.smoothstep(phase,.1,.56)*(1-MathUtils.smoothstep(phase,.67,1)) : 0;
    const follow=(gesture?.right?1:-1)*accent;
    const target=MathUtils.clamp(requested,-LOOK_LIMIT,LOOK_LIMIT)*(1-.38*impact-.24*accent);
    this.look=MathUtils.damp(this.look,target,17,elapsed);
    if(this.faceAxis && this.neck && !glanceOnly && Number.isFinite(lookPitch)){
      const tilt=.32*Math.tanh(lookPitch*1.65)*(1-.65*impact-.5*recovery);
      this.pitch=MathUtils.damp(this.pitch,tilt,11,elapsed);
    }else this.pitch=0;
    if(Math.max(Math.abs(this.look),Math.abs(this.pitch),impact,accent,recovery)<1e-5) {
      this.posture?.settleNeck();
      return;
    }
    this.root.getWorldQuaternion(this.rootBasis);
    const chestWeight=this.chest && !glanceOnly ? .16 : 0, neckWeight=this.neck ? .28 : 0;
    this.add(this.chest,Y,this.look*chestWeight+.22*follow);
    if(!glanceOnly)this.add(this.chest,X,-.19*impact+.16*recovery);
    this.add(this.neck,Y,this.look*neckWeight-.04*follow);
    this.add(this.neck,X,-.062*impact);
    this.add(this.head,Y,this.look*(1-chestWeight-neckWeight)-.06*follow);
    this.add(this.head,X,.115*impact+.08*recovery);
    this.posture?.settleNeck();
    if(Math.abs(this.pitch)>1e-5)this.tilt();
  }
}
