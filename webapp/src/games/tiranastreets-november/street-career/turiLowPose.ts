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
  private readonly rotation = new Quaternion();
  private readonly parent = new Quaternion();
  private readonly feet = new Map<string, Quaternion>();

  constructor(private root: Object3D, private bones: Map<string, Bone>) {
    this.rest = new TuriRest(root, bones);
    const inverse = root.getWorldQuaternion(new Quaternion()).invert();
    for (const side of sides) {
      const foot = bones.get(side+'foot');
      if (foot) this.feet.set(side,foot.getWorldQuaternion(new Quaternion()).premultiply(inverse));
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
  plant(blend: number, gait: number, speed: number, dx: number, dz: number, floor: number) {
    const stride = MathUtils.smoothstep(speed,0,1.4);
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
      this.root.localToWorld(offset);
      offset.y = floor+.148+.045*Math.max(0,sign*Math.cos(gait))*stride;
      foot.getWorldPosition(this.current);
      this.current.y += .52*blend;
      this.current.lerp(offset,blend);
      foot.getWorldQuaternion(this.rotation);
      this.rotation.slerp(this.root.getWorldQuaternion(this.parent).multiply(rest),blend);
      if (solveHumanoidLimb(this.root,this.bones,side,this.current,true))
        foot.quaternion.copy(foot.parent.getWorldQuaternion(this.parent).invert().multiply(this.rotation));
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
