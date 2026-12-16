import {Bone, MathUtils, Object3D, Quaternion, Vector3} from 'three';
import {solveHumanoidLimb} from './humanoidRig.mjs';

const sides = ['left','right'] as const;
const up = new Vector3(0,1,0);
const difference = (to:number,from:number) => Math.atan2(Math.sin(to-from),Math.cos(to-from));

/** Standing turns on the original Hija skeleton. The camera and controller
 * stay independent. Small glances use the existing head and chest layer.
 * Larger turns transfer support between the boots in two short steps. */
export class TuriPivot {
  private start = 0;
  private angle = 0;
  private phase = 0;
  private body = 0;
  private weight = 0;
  private readonly origin = new Vector3();
  private readonly toe = new Vector3();
  private readonly contacts = {left:new Vector3(),right:new Vector3()};
  private readonly planted = {left:false,right:false};
  private readonly hip = new Vector3();
  private readonly ankle = new Vector3();
  private readonly axis = new Vector3();
  private readonly pole = new Vector3();
  private readonly footRotation = new Quaternion();
  private readonly rotation = new Quaternion();

  constructor(private root:Object3D,private bones:Map<string,Bone>) {}

  advance(standing:boolean,walking:boolean,previous:number,target:number,follow:number,dt:number) {
    if (!standing) {
      // Blend a cancelled swing into the first stride. A new action or
      // viewpoint takes ownership of the entire rig immediately.
      this.weight = walking ? Math.max(0,this.weight-dt/.10) : 0;
      if (!this.weight) this.angle=0;
      return follow;
    }
    if (this.weight < 1) {
      const delta = difference(target,previous);
      if (Math.abs(delta)<.25 || !dt) {
        this.weight=0;
        return previous;
      }
      this.planted.left=this.planted.right=false;
      this.start=previous;
      this.angle=MathUtils.clamp(delta,-Math.PI/2,Math.PI/2);
      this.phase=0;
      this.weight=1;
    }
    // Compare headings from the return threshold. This catches a fast
    // reversal without mistaking a wrap past the opposite heading for one.
    const back=this.phase<.5 && difference(target,this.start+.45*this.angle)*this.angle<0;
    this.phase=MathUtils.clamp(this.phase+(back?-dt:dt)/(.29+.09*Math.abs(this.angle)),0,1);
    this.body=MathUtils.smoothstep(this.phase,0,1);
    if (this.phase===0 || this.phase===1) this.weight=0;
    return this.start+this.body*this.angle;
  }

  pose() {
    if (!this.weight) return;
    this.root.getWorldPosition(this.origin);
    const amplitude = .036+.04*Math.abs(this.angle);
    let lean=0;
    for (const side of sides) {
      const foot=this.bones.get(side+'foot'),knee=foot?.parent,thigh=knee?.parent;
      if (!foot || !knee || !thigh) continue;
      const left=side==='left';
      const leading=left===(this.angle>0);
      const t=MathUtils.clamp(this.phase*2-(leading?0:1),0,1);
      const lift=Math.sin(Math.PI*t)**2*this.weight;
      const twist=(MathUtils.smoothstep(t,0,1)-this.body)*this.angle*this.weight;
      lean+=(left?1:-1)*lift;
      if (!lift && !twist) continue;

      // Capture the live knee's bend direction. This idle clip has a
      // staggered stance and each knee points along a different axis.
      thigh.getWorldPosition(this.hip);
      foot.getWorldPosition(this.ankle);
      this.axis.subVectors(this.ankle,this.hip).normalize();
      knee.getWorldPosition(this.pole).sub(this.hip);
      this.pole.addScaledVector(this.axis,-this.pole.dot(this.axis)).applyAxisAngle(up,twist*.6);

      // Counter the root rotation on the planted side. The stepping sole
      // swings around the pelvis and lands flat before the other lifts.
      this.rotation.setFromAxisAngle(up,twist);
      this.ankle.sub(this.origin).applyQuaternion(this.rotation).add(this.origin);
      const toe=this.bones.get(side+'toebase');
      if (toe && (leading ? t===1 : t===0)) {
        // Cancel the small drift of the idle clip under the supporting
        // toe. Keep contact relative to the actor so a warp never stretches
        // the leg. Release into the clip as the second swing settles.
        toe.getWorldPosition(this.toe).sub(this.origin).applyQuaternion(this.rotation);
        const contact=this.contacts[side];
        if (!this.planted[side]) {
          contact.copy(this.toe);
          this.planted[side]=true;
        }
        const lock=this.weight*(1-MathUtils.smoothstep(this.phase,.81,1));
        this.ankle.addScaledVector(this.toe.sub(contact),-lock);
      }
      this.ankle.y+=amplitude*lift;
      foot.getWorldQuaternion(this.footRotation).premultiply(this.rotation);
      if (solveHumanoidLimb(this.root,this.bones,side,this.ankle,true,this.pole))
        foot.quaternion.copy(knee.getWorldQuaternion(this.rotation).invert().multiply(this.footRotation));
    }
    const spine=this.bones.get('spine');
    if (spine?.parent && lean) {
      this.axis.set(0,0,1).applyQuaternion(this.root.getWorldQuaternion(this.rotation));
      this.axis.applyQuaternion(spine.parent.getWorldQuaternion(this.rotation).invert());
      spine.quaternion.premultiply(this.rotation.setFromAxisAngle(this.axis,.048*lean));
    }
  }
}
