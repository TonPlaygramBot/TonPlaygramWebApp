import {Bone, MathUtils, Object3D, Quaternion, Vector3} from 'three';
import {solveHumanoidLimb} from './humanoidRig.mjs';
import {TuriRest} from './turiFall.mjs';

const sides = ['left', 'right'] as const;

/** The motor immediately clamps eye height under low ceilings. The visible
 * pelvis has its own short, reversible transition, with no camera changes. */
export class TuriLowPose {
  private crouch?: number;
  private restTime = 0;
  private readonly rest: TuriRest;
  private readonly axis = new Vector3();
  private readonly target = new Vector3();
  private readonly current = new Vector3();
  private readonly hip = new Vector3();
  private readonly bend = new Vector3();
  private readonly turn = new Quaternion();
  private readonly rotation = new Quaternion();
  private readonly parent = new Quaternion();
  private readonly feet = new Map<string, {rotation: Quaternion; height: number; reach: number}>();
  private readonly fitted: boolean;
  private readonly stretch?: {fit: Object3D; scale: Vector3};

  constructor(private root: Object3D, private bones: Map<string, Bone>) {
    this.rest = new TuriRest(root, bones);
    this.fitted = !!root.userData.careerCharacter;
    const fit = root.children[0];
    if (this.fitted && fit && (fit.scale.x !== fit.scale.y || fit.scale.z !== fit.scale.y)) {
      this.stretch = {fit,scale:fit.scale.clone()};
      fit.scale.setScalar(fit.scale.y);
    }
    const inverse = root.getWorldQuaternion(new Quaternion()).invert();
    for (const side of sides) {
      const foot = bones.get(side+'foot');
      let reach = 0;
      if (this.fitted && foot?.parent?.parent) {
        const knee=foot.parent.getWorldPosition(this.bend);
        reach=.997*(knee.distanceTo(foot.parent.parent.getWorldPosition(this.hip))+
          knee.distanceTo(foot.getWorldPosition(this.current)));
      }
      // Fitted Career templates are grounded at local Y=0 before the mixer
      // runs. The ankle sits at a different height above each model's sole.
      if (foot) this.feet.set(side,{
        reach,
        rotation: foot.getWorldQuaternion(new Quaternion()).premultiply(inverse),
        height: this.fitted ? root.worldToLocal(foot.getWorldPosition(this.current)).y : .148
      });
    }
    if (this.stretch) {
      fit.scale.copy(this.stretch.scale);
      fit.updateWorldMatrix(false,true);
    }
  }

  lower(crouched: boolean, dt: number, eyeBlend: number, active: boolean) {
    if (!active) {
      this.crouch = undefined;
      return eyeBlend;
    }
    const direction = crouched ? 1 : -1;
    this.crouch = MathUtils.clamp((this.crouch ?? Number(crouched)) + direction*dt/.23,0,1);
    return MathUtils.smoothstep(this.crouch,0,1);
  }

  // Start at the playing clip's ankle (including its lift). Bend each knee
  // toward the character's own facing and keep the boot level in world space.
  // Royale lays its measured stride over these contacts afterwards.
  plant(blend: number, gait: number, speed: number, dx: number, dz: number, floor: number, idleWeight=0) {
    // Measure joint angles in the unstretched rig space. Norest's wider
    // wardrobe otherwise makes world-space IK shorten the legs as they bend.
    if (!this.stretch) return this.plantFeet(blend,gait,speed,dx,dz,floor,idleWeight);
    const {fit,scale} = this.stretch;
    fit.scale.setScalar(scale.y);
    try {
      this.plantFeet(blend,gait,speed,dx,dz,floor,idleWeight);
    } finally {
      fit.scale.copy(scale);
      fit.updateWorldMatrix(false,true);
    }
  }

  private plantFeet(blend: number, gait: number, speed: number, dx: number, dz: number, floor: number, idleWeight: number) {
    const stride = MathUtils.smoothstep(speed,0,1.4);
    const still = MathUtils.smoothstep(idleWeight,.45,1);
    const phase = this.crouch ?? blend;
    // Lift before advancing and touch down only after the foot has stopped.
    // A retargeted idle can rest its weight on the trailing shoe. Ease
    // onto the leading one first, and reverse the same transfer on rising.
    const support = this.fitted ? MathUtils.lerp(blend,MathUtils.smoothstep(phase,0,.25),still) : blend;
    const step = MathUtils.smoothstep(phase,this.fitted ? .25 : .1,.86);
    const lift = (this.fitted ? MathUtils.smoothstep(phase,.17,.45) : MathUtils.smoothstep(phase,0,.33))*
      (1-MathUtils.smoothstep(phase,.58,1));
    const keepBend = still*(1-MathUtils.smoothstep(phase,0,.7));
    const spine = this.bones.get('spine');
    if (spine?.parent) {
      this.axis.set(1,0,0).applyQuaternion(this.root.getWorldQuaternion(this.rotation));
      this.axis.applyQuaternion(spine.parent.getWorldQuaternion(this.parent).invert());
      spine.quaternion.premultiply(this.rotation.setFromAxisAngle(this.axis,.28*blend));
    }
    for (const side of sides) {
      const foot = this.bones.get(side+'foot'), rest = this.feet.get(side);
      if (!foot?.parent || !rest) continue;
      const sign = side === 'left' ? 1 : -1;
      const travel = sign*Math.sin(gait)*stride;
      const offset = this.target.set(.151*sign+.14*dx*travel,0,.215+.105*dz*travel);
      if (this.stretch) {
        const {fit,scale} = this.stretch;
        // Undo just the fitted width and depth on the target as well.
        offset.sub(fit.position).divide(scale).multiplyScalar(scale.y).add(fit.position);
      }
      this.root.localToWorld(offset);
      offset.y = floor+rest.height+.045*Math.max(0,sign*Math.cos(gait))*stride;
      foot.getWorldPosition(this.current);
      const knee=foot.parent, thigh=knee.parent;
      if (keepBend && thigh) {
        // Store the clip's knee direction perpendicular to hip → ankle.
        this.axis.subVectors(this.current,thigh.getWorldPosition(this.hip)).normalize();
        knee.getWorldPosition(this.bend).sub(this.hip);
        this.bend.addScaledVector(this.axis,-this.bend.dot(this.axis));
      }
      this.current.y += .52*blend;
      // Hija stands with one foot well behind the pelvis. Keep the leading
      // sole on its live idle contact and step the trailing one forward.
      // Reading the unmodified clip in actor space works at every heading.
      const trailing = still ? MathUtils.smoothstep(-this.root.worldToLocal(this.axis.copy(this.current)).z,.04,.19) : 0;
      const transfer = MathUtils.lerp(blend,step*trailing,still);
      const height = MathUtils.lerp(this.current.y,offset.y,support);
      this.current.lerp(offset,transfer);
      // A single reversible phase drives lift, travel and rotation. Changing
      // direction or pausing halfway through the step preserves the pose.
      this.current.y = height+.08*lift*trailing*still;
      foot.getWorldQuaternion(this.rotation);
      // A borrowed idle may pitch the leading foot too. Keep its horizontal
      // contact but level both fitted shoes as the ankle height settles.
      this.rotation.slerp(this.root.getWorldQuaternion(this.parent).multiply(rest.rotation),this.fitted ? support : transfer);
      if (!solveHumanoidLimb(this.root,this.bones,side,this.current,true)) continue;
      if (keepBend && thigh?.parent) {
        // The solver faces the knee forward. Ease out of the idle clip's
        // sideways bend around the solved leg axis, keeping both ends fixed.
        this.axis.subVectors(this.current,this.hip).normalize();
        knee.getWorldPosition(this.target).sub(this.hip);
        this.target.addScaledVector(this.axis,-this.target.dot(this.axis));
        const cosine=this.target.dot(this.bend);
        const sine=this.axis.dot(this.target.cross(this.bend));
        if (Math.hypot(sine,cosine)>1e-6) {
          this.axis.applyQuaternion(thigh.parent.getWorldQuaternion(this.parent).invert());
          thigh.quaternion.premultiply(this.turn.setFromAxisAngle(this.axis,Math.atan2(sine,cosine)*keepBend));
        }
      }
      foot.quaternion.copy(knee.getWorldQuaternion(this.parent).invert().multiply(this.rotation));
    }
  }

  // Pedal anchors are ankle positions in the tilted cabin. Some fitted
  // thigh roots are well behind the pelvis and cannot reach a stock driver's
  // target. Slide back along the footwell instead of lifting a shoe in the air.
  drive(left: Vector3, right: Vector3) {
    const {root,bones,stretch} = this;
    if (stretch) stretch.fit.scale.setScalar(stretch.scale.y);
    try {
      const facing=root.getWorldQuaternion(this.rotation);
      for (const side of sides) {
        const foot=bones.get(side+'foot'), rest=this.feet.get(side);
        const knee=foot?.parent, thigh=knee?.parent;
        if (!foot || !rest || !knee || !thigh) continue;
        const target=root.worldToLocal(this.target.copy(side==='left' ? left : right));
        if (stretch) target.sub(stretch.fit.position).divide(stretch.scale)
          .multiplyScalar(stretch.scale.y).add(stretch.fit.position);
        const start=root.worldToLocal(thigh.getWorldPosition(this.hip));
        // The lower links do not change length. Leave slight knee flexion
        // at full extension rather than solving a singular straight chain.
        const reach=rest.reach;
        const span=reach*reach-(target.x-start.x)**2-(target.y-start.y)**2;
        target.z=Math.min(target.z,start.z+Math.sqrt(Math.max(0,span)));
        if (solveHumanoidLimb(root,bones,side,root.localToWorld(target),true))
          foot.quaternion.copy(knee.getWorldQuaternion(this.parent).invert().multiply(facing).multiply(rest.rotation));
      }
    } finally {
      if (stretch) {
        stretch.fit.scale.copy(stretch.scale);
        stretch.fit.updateWorldMatrix(false,true);
      }
    }
  }

  // Sit, then recline. Reverse continuously even on a second tap half way
  // down. Movement releases the pose faster than the normal rise.
  relax(active: boolean, resting: boolean, floor: number, dt: number, moving: boolean) {
    if (!active) {
      this.restTime = 0;
      return;
    }
    this.restTime = MathUtils.clamp(this.restTime + dt*(resting ? 1 : moving ? -4 : -1.4),0,1.16);
    if (this.restTime > 0) this.rest.apply(this.restTime, floor);
  }
}
