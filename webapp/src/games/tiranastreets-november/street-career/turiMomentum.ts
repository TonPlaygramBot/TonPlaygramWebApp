import {Bone,MathUtils,Quaternion,Vector3} from 'three';

// Spread the bank up the spine. Keep the eyes close to level without
// flattening the nod or glance authored into the current animation.
const shares = [.48,.32,.20,-.72] as const;

/** A visual layer for Turi's free third-person stride. Using two damped
 * samples of the actual velocity gives a short transient on acceleration,
 * corners and braking, with zero residual lean at constant speed. */
export class TuriMomentum {
  private readonly chain: Bone[] = [];
  private readonly parent = new Quaternion();
  private readonly offset = new Quaternion();
  private readonly axis = new Vector3();
  private primed = false;
  private fastX = 0;
  private fastZ = 0;
  private slowX = 0;
  private slowZ = 0;

  constructor(bones: Map<string,Bone>) {
    let parent = bones.get('hips');
    for (const name of ['spine','spine1','spine2','neck']) {
      const bone = bones.get(name);
      if (!parent || !bone || bone.parent !== parent) break;
      this.chain.push(bone);
      parent = bone;
    }
  }

  // Called on the freshly sampled clip, including when the clock is paused.
  update(enabled: boolean, x: number, z: number, dt: number, pushOff=0) {
    if (this.chain.length !== shares.length) return;
    const speed = Math.hypot(x,z);
    if (!enabled || !Number.isFinite(speed) || !Number.isFinite(dt)) {
      this.primed = false;
      return;
    }
    // A camera cut, respawn or traversal exit must not create an impulse.
    if (!this.primed || speed > 14) {
      this.primed = speed <= 14;
      this.fastX = this.slowX = x;
      this.fastZ = this.slowZ = z;
      return;
    }
    const elapsed = MathUtils.clamp(dt,0,.1);
    const fast = 1-Math.exp(-18*elapsed);
    const slow = 1-Math.exp(-5*elapsed);
    this.fastX += (x-this.fastX)*fast;
    this.fastZ += (z-this.fastZ)*fast;
    this.slowX += (x-this.slowX)*slow;
    this.slowZ += (z-this.slowZ)*slow;
    const dx = this.fastX-this.slowX, dz = this.fastZ-this.slowZ;
    const change = Math.hypot(dx,dz);
    if (change < .002) return;
    // During the first step, drive the shoulders over the loaded leg.
    // A cancelled start or a turn stops contributing as acceleration turns away.
    const forward=speed>0 ? Math.max(0,(dx*x+dz*z)/(change*speed)) : 0;
    const lean = .14*Math.tanh(change*.32)+.17*pushOff*forward;
    // World up crossed with the change in velocity, converted to the
    // parent frame at each joint. Hips and both foot paths stay untouched.
    this.chain[0].parent!.getWorldQuaternion(this.parent);
    for (let i=0; i<this.chain.length; i++) {
      const joint = this.chain[i].quaternion;
      this.axis.set(dz/change,0,-dx/change).applyQuaternion(this.offset.copy(this.parent).invert());
      joint.premultiply(this.offset.setFromAxisAngle(this.axis,lean*shares[i])).normalize();
      this.parent.multiply(joint);
    }
  }
}
