import {Bone,MathUtils,Object3D,Quaternion,Vector3} from 'three';
import {solveHumanoidLimb} from './humanoidRig.mjs';
import {TuriTraversalPose} from './turiTraversalPose.mjs';

const smooth=MathUtils.smoothstep;
const sides=['left','right'] as const;
const entrySpeed=5.4, plantTime=.095, settleTime=.50, releaseTime=.13;

/** Catch the last running stride on one boot. The other leg steps through
 * before the support foot returns to Hija's staggered, left-leading idle. */
export class TuriBrakeStep {
  private readonly legs:TuriTraversalPose;
  private readonly contact=new Vector3();
  private readonly plantedFacing=new Quaternion();
  private readonly target=new Vector3();
  private readonly facing=new Quaternion();
  private readonly sample=new Vector3();
  private readonly shift=new Vector3();
  private readonly axis=new Vector3();
  private readonly ankle=new Vector3();
  private readonly pole=new Vector3();
  private readonly hip=new Vector3();
  private readonly rotation=new Quaternion();
  private readonly boot=new Quaternion();
  private readonly hips?:Bone;
  private previousSpeed=0;
  private age=0;
  private release=0;
  private lead?:string;
  private planted=false;

  constructor(private root:Object3D,private bones:Map<string,Bone>) {
    this.legs=new TuriTraversalPose(root,bones);
    this.hips=bones.get('hips');
  }

  restore(){
    // Three can skip an unchanged position track, particularly on pause.
    if(this.hips && this.shift.lengthSq())this.hips.position.copy(this.sample);
    this.shift.set(0,0,0);
  }

  advance(enabled:boolean,speed:number,previousYaw:number,follow:number,dt:number) {
    this.restore();
    if(!enabled || !Number.isFinite(speed)){
      this.previousSpeed=this.age=0;
      return follow;
    }
    if(dt>0){
      // The last part of a run and a sprint share a short stopping distance.
      // Use measured travel so a blocked controller stops too.
      if(!this.age && this.previousSpeed>entrySpeed && speed<=entrySpeed && this.previousSpeed-speed>10*dt){
        this.lead=undefined;
        this.planted=false;
        this.release=0;
        this.age=dt;
      }else if(this.age){
        this.age+=dt;
        // Release into a new stride, an analog slowdown that levels off,
        // or a standing turn. Repeated motor samples can have equal speed.
        const turning=speed<.08 && Math.abs(follow-previousYaw)>.04;
        const stillMoving=speed>Math.max(.12,entrySpeed+.5-this.age*19);
        if(this.release || turning || speed>this.previousSpeed+.05 || stillMoving)
          this.release+=dt;
        if(this.age>=settleTime || this.release>=releaseTime)this.age=0;
      }
      this.previousSpeed=speed;
    }
    // Let the supporting knee unload before a full reversal. Input,
    // displacement and camera heading continue on the motor's clock.
    return this.age ? previousYaw+MathUtils.clamp(follow-previousYaw,-15*dt,15*dt) : follow;
  }

  pose(){
    const t=this.age, hips=this.hips;
    if(!t || !hips?.parent)return;
    // A warp can reuse the player object. Discard a stale world contact
    // before it pulls a leg across the body.
    if(this.planted && Math.hypot(this.contact.x-this.root.position.x,this.contact.z-this.root.position.z)>.55){
      this.age=0;
      return;
    }
    const lead=this.lead??=this.legs.leadingFoot();
    const side=lead==='left' ? 1 : -1;
    const weight=1-smooth(this.release,0,releaseTime);
    const load=smooth(t,.025,.15)*(1-smooth(t,.16,.32))*weight;
    this.root.getWorldQuaternion(this.facing);
    if(load){
      this.sample.copy(hips.position);
      const hip=hips.getWorldPosition(this.target);
      const drop=MathUtils.clamp(hip.y-this.root.position.y-.815,0,.17);
      this.shift.set(.045*side,-drop,.042).applyQuaternion(this.facing).multiplyScalar(load);
      hips.position.copy(hips.parent.worldToLocal(hip.add(this.shift)));
    }
    for(const foot of sides){
      const support=foot===lead;
      const settle=support ? smooth(t,.31,settleTime) : smooth(t,.17,.32);
      const amount=weight*smooth(t,0,support ? plantTime : .14)*(1-settle);
      if(!amount)continue;
      if(support){
        // Fix both position and orientation until the other foot has landed.
        // Follow only the height of the ground as the motor crosses a step.
        if(!this.planted){
          this.root.localToWorld(this.contact.set(.145*side,.15,.16));
          this.plantedFacing.copy(this.facing);
          this.planted=t>=plantTime;
        }
        this.target.copy(this.contact);
        this.target.y=this.root.position.y+.15;
      }else this.root.localToWorld(this.target.set(-.145*side,.295,-.235));
      this.place(foot,support,amount);
    }
  }

  private place(side:typeof sides[number],support:boolean,amount:number) {
    const foot=this.bones.get(side+'foot'),knee=foot?.parent,thigh=knee?.parent;
    const sole=this.legs.soles.get(side);
    if(!foot || !knee || !thigh || !sole)return;
    // Blend ankle positions in world space. Blending only joint rotations
    // would sweep the toe through the pavement on the long step back.
    thigh.getWorldPosition(this.hip);
    foot.getWorldPosition(this.ankle);
    this.axis.subVectors(this.ankle,this.hip).normalize();
    knee.getWorldPosition(this.pole).sub(this.hip);
    this.pole.addScaledVector(this.axis,-this.pole.dot(this.axis)).normalize();
    this.pole.lerp(this.axis.set(0,0,1).applyQuaternion(this.facing),amount);
    this.ankle.sub(this.shift).lerp(this.target,amount);
    const lift=support ? (this.age<plantTime ? .045 : .085) : .018;
    this.ankle.y+=lift*Math.sin(Math.PI*amount);
    this.rotation.copy(support?this.plantedFacing:this.facing);
    if(!support)this.rotation.multiply(this.boot.setFromAxisAngle(this.axis.set(1,0,0),.32));
    this.rotation.multiply(sole);
    foot.getWorldQuaternion(this.boot).slerp(this.rotation,amount);
    if(solveHumanoidLimb(this.root,this.bones,side,this.ankle,true,this.pole))
      foot.quaternion.copy(knee.getWorldQuaternion(this.rotation).invert().multiply(this.boot));
  }
}
