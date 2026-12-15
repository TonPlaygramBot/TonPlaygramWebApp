import {Bone, MathUtils, Object3D, Quaternion, Vector3} from 'three';
import {TuriTraversalPose} from './turiTraversalPose.mjs';

const sides = ['left','right'] as const;

/** A reversible layer on top of the live clip. The root's planar movement
 * and the eye/collision heights still come entirely from the motor. */
export class TuriStance {
  private level = 0;
  private readonly legs: TuriTraversalPose;
  private readonly target = new Vector3();
  private readonly origin = new Vector3();
  private readonly axis = new Vector3();
  private readonly parent = new Quaternion();
  private readonly rotation = new Quaternion();
  private readonly facing = new Quaternion();
  private readonly shoulders: [Bone | undefined, Bone | undefined];
  private readonly spine: (Bone | undefined)[];

  constructor(private root:Object3D, private bones:Map<string,Bone>) {
    this.legs = new TuriTraversalPose(root,bones);
    this.shoulders = [bones.get('leftarm'),bones.get('rightarm')];
    this.spine = [bones.get('spine'),bones.get('spine1'),bones.get('spine2')];
  }

  private turn(bone:Bone | undefined,x:number,y:number,z:number,angle:number){
    if(!bone?.parent || !angle)return;
    bone.parent.getWorldQuaternion(this.parent).invert();
    this.axis.set(x,y,z).applyQuaternion(this.facing).applyQuaternion(this.parent);
    bone.quaternion.premultiply(this.rotation.setFromAxisAngle(this.axis,angle));
  }

  update(available:boolean,ready:boolean,speed:number,crouch:number,time:number,dt:number) {
    if(!available){
      this.level=0;
      return;
    }
    this.level=MathUtils.clamp(this.level+dt*(ready ? 1/.18 : -1/.26),0,1);
    if(!this.level)return;
    const weight=MathUtils.smoothstep(this.level,0,1)*(1-crouch);
    if(!weight)return;

    // Retain the clip's stride at speed. At rest take a staggered stance,
    // allowing the pelvis to settle while both boots stay on the pavement.
    const still=1-MathUtils.smoothstep(speed,0,3.2);
    const settled=weight*still;
    const breath=Math.sin(time*3.1);
    this.root.position.y-=(.079+.004*breath)*settled;
    if(settled>0){
      for(const side of sides){
        const sign=side==='left' ? 1 : -1;
        this.target.set(.166*sign,.149,.045+.145*sign);
        this.legs.solve(side,true,this.target,settled);
      }
    }

    // The idle clip periodically looks over a shoulder. Counter only the
    // measured yaw of that sample, leaving the walk's vertical swing intact.
    const [left,right]=this.shoulders;
    if(!left||!right)return;
    this.root.getWorldQuaternion(this.facing);
    left.getWorldPosition(this.target).sub(right.getWorldPosition(this.axis))
      .applyQuaternion(this.parent.copy(this.facing).invert());
    const yaw=Math.atan2(-this.target.z,this.target.x);
    const align=MathUtils.clamp(-.24-yaw,-.85,.85)*weight;
    for(const part of this.spine)this.turn(part,0,1,0,align/3);
    const lean=(.115+.012*breath)*weight;
    this.turn(this.spine[0],1,0,0,lean);
    this.turn(this.bones.get('neck'),1,0,0,-.64*lean);
    this.turn(this.bones.get('head'),0,1,0,.16*weight);
  }

  // Third-person hands stay in torso space even when the look direction
  // pitches overhead. The eye camera keeps its own separate framing.
  hands(left:Vector3,right:Vector3,eyeY:number,time:number){
    const rise=.008*Math.sin(time*3.1);
    const y=eyeY+rise-.045;
    this.root.localToWorld(left.set(.169,y-.185,.36));
    this.root.localToWorld(right.set(-.168,y-.142,.265));
  }

  // Roll the forearm about the measured elbow-to-wrist axis. This leaves
  // both contacts fixed and avoids twisting the wrist to turn the palm.
  finishHand(side:'left'|'right'){
    const arm=this.bones.get(side+'forearm'),hand=this.bones.get(side+'hand');
    if(!arm || !hand || hand.parent!==arm || hand.position.lengthSq()<1e-8)return;
    this.axis.copy(hand.position).normalize();
    arm.quaternion.multiply(this.rotation.setFromAxisAngle(this.axis,side==='left'?-.91:.91));

    // The two thumbs have different lengths. Fold only the end joint,
    // stopping at the pad of the curled index finger. The fold axis is
    // perpendicular to the bone so the change adds no axial twist.
    const joint=this.bones.get(side+'handthumb3'),tip=this.bones.get(side+'handthumb4');
    const finger=this.bones.get(side+'handindex4');
    if(!joint?.parent || !tip || tip.parent!==joint || !finger)return;
    const end=tip.getWorldPosition(this.axis);
    const goal=finger.getWorldPosition(this.target);
    const pad=.017;
    if(end.distanceToSquared(goal)<=pad*pad)return;
    const origin=joint.getWorldPosition(this.origin);
    end.sub(origin);
    goal.sub(origin);
    const a=end.length(),b=goal.length();
    if(a<1e-5||b<1e-5)return;
    const gap=Math.acos(MathUtils.clamp((a*a+b*b-pad*pad)/(2*a*b),-1,1));
    const fold=MathUtils.clamp(end.angleTo(goal)-gap,0,.85);
    this.axis.cross(goal);
    if(this.axis.lengthSq()<1e-14)return;
    this.axis.normalize().applyQuaternion(joint.parent.getWorldQuaternion(this.parent).invert());
    joint.quaternion.premultiply(this.rotation.setFromAxisAngle(this.axis,fold));
  }
}
