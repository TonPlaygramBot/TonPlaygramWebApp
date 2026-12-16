import {Bone,MathUtils,Object3D,Quaternion,Vector3} from 'three';
import {solveHumanoidLimb} from './humanoidRig.mjs';
import {TuriTraversalPose} from './turiTraversalPose.mjs';

const smooth=MathUtils.smoothstep;
const sides=['left','right'] as const;
const entrySpeed=5.4, plantTime=.095, settleTime=.50, releaseTime=.13;

/** Hija starts and stops in a staggered, left-leading idle. Both transfers
 * place the feet in world space over the live walk/run clip. */
export class TuriGroundSteps {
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
  private still=0;
  private start=0;
  private drive=0;
  private readonly origin=new Vector3();
  private readonly rearToe=new Vector3();
  private readonly toeOffset=new Vector3();
  private readonly rearBoot=new Quaternion();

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
      this.previousSpeed=this.age=this.still=this.start=0;
      return follow;
    }
    if(dt>0){
      if(this.start)this.start+=dt;
      if(this.start>=.25)this.start=0;
      if(!this.age && !this.start && speed<.08){
        this.still+=dt;
        this.origin.copy(this.root.position);
      }else{
        if(this.still>=.18 && speed>.08)this.beginStart(previousYaw,dt);
        this.still=0;
      }
      // The last part of a run and a sprint share a short stopping distance.
      // Use measured travel so a blocked controller stops too.
      if(!this.age && this.previousSpeed>entrySpeed && speed<=entrySpeed && this.previousSpeed-speed>10*dt){
        this.start=0;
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

  // Before the mixer samples Walk, the bones still hold the last idle.
  // The motor has already translated the root by this frame's displacement.
  private beginStart(yaw:number,dt:number){
    const foot=this.bones.get('rightfoot'), toe=this.bones.get('righttoebase');
    if(!foot || !toe)return;
    const move=this.axis.subVectors(this.root.position,this.origin);
    const distance=Math.hypot(move.x,move.z);
    if(!distance || distance>.4 || move.x*Math.sin(yaw)+move.z*Math.cos(yaw)<.7*distance)return;
    toe.getWorldPosition(this.rearToe);
    if(this.rearToe.y-this.root.position.y>.07)return;
    foot.getWorldQuaternion(this.rearBoot);
    this.toeOffset.subVectors(this.rearToe,foot.getWorldPosition(this.ankle))
      .applyQuaternion(this.rotation.copy(this.rearBoot).invert());
    this.rearToe.sub(move);
    this.rearToe.y-=this.origin.y;
    this.start=dt;
    this.drive=0;
  }

  private pushOff(){
    const t=this.start;
    const distance=Math.hypot(this.root.position.x-this.origin.x,this.root.position.z-this.origin.z);
    // A faster launch reaches the end of the planted leg sooner. A tap
    // or a slow walk still hands back to the live clip on time.
    const weight=1-Math.max(smooth(t,.13,.25),smooth(distance,.24,.73));
    if(!weight){this.start=0;return;}
    this.drive=Math.max(this.drive,smooth(this.previousSpeed,.25,2));
    const push=this.drive*smooth(t,0,.10);
    const load=push*weight;
    this.root.getWorldQuaternion(this.facing);
    this.loadHips(-.036,.845,.05,load);

    // Roll the rear heel around the toe measured on this skin, including
    // the outward turn of its idle boot. Release only after the push.
    this.orient('right',this.facing,.95);
    this.rotation.slerp(this.rearBoot,1-push);
    this.target.copy(this.rearToe);
    this.target.y+=this.root.position.y;
    this.target.sub(this.axis.copy(this.toeOffset).applyQuaternion(this.rotation));
    this.place('right',weight,.09*this.drive,load);

    // The left knee leads. Unfold that leg into the playing stride.
    const reach=Math.max(smooth(t,.11,.213),smooth(distance,.23,.635));
    this.root.localToWorld(this.target.set(.118,.345-.19*reach,.135+.19*reach));
    this.orient('left',this.facing,.27*(1-reach));
    this.place('left',load,0);
    return load;
  }

  private loadHips(x:number,height:number,z:number,load:number){
    const hips=this.hips;
    if(!load || !hips?.parent)return;
    this.sample.copy(hips.position);
    const hip=hips.getWorldPosition(this.target);
    const drop=MathUtils.clamp(hip.y-this.root.position.y-height,0,.17);
    this.shift.set(x,-drop,z).applyQuaternion(this.facing).multiplyScalar(load);
    hips.position.copy(hips.parent.worldToLocal(hip.add(this.shift)));
  }

  pose(){
    if(this.start)return this.pushOff();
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
    this.loadHips(.045*side,.815,.042,load);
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
      const lift=support ? (t<plantTime ? .045 : .085) : .018;
      this.orient(foot,support ? this.plantedFacing : this.facing,support ? 0 : .32);
      this.place(foot,amount,lift);
    }
  }

  private orient(side:typeof sides[number],facing:Quaternion,pitch:number) {
    this.rotation.copy(facing);
    if(pitch)this.rotation.multiply(this.boot.setFromAxisAngle(this.axis.set(1,0,0),pitch));
    const sole=this.legs.soles.get(side);
    if(sole)this.rotation.multiply(sole);
  }

  private place(side:typeof sides[number],amount:number,lift:number,kneeWeight=amount) {
    if(!amount || !this.legs.soles.has(side))return;
    const foot=this.bones.get(side+'foot'),knee=foot?.parent,thigh=knee?.parent;
    if(!foot || !knee || !thigh)return;
    // Blend ankle positions in world space. Blending only joint rotations
    // would sweep the toe through the pavement on the long step back.
    thigh.getWorldPosition(this.hip);
    foot.getWorldPosition(this.ankle);
    this.axis.subVectors(this.ankle,this.hip).normalize();
    knee.getWorldPosition(this.pole).sub(this.hip);
    this.pole.addScaledVector(this.axis,-this.pole.dot(this.axis)).normalize();
    this.pole.lerp(this.axis.set(0,0,1).applyQuaternion(this.facing),kneeWeight);
    this.ankle.sub(this.shift).lerp(this.target,amount);
    this.ankle.y+=lift*Math.sin(Math.PI*amount);
    foot.getWorldQuaternion(this.boot).slerp(this.rotation,amount);
    if(solveHumanoidLimb(this.root,this.bones,side,this.ankle,true,this.pole))
      foot.quaternion.copy(knee.getWorldQuaternion(this.rotation).invert().multiply(this.boot));
  }
}
