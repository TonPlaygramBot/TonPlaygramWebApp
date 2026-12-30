import {Bone,MathUtils,Quaternion,Vector3} from 'three';

// Spread the bank up the spine. Keep the eyes close to level without
// flattening the nod or glance authored into the current animation.
const shares = [.48,.32,.20,-.72] as const;
const fastRate = 18, slowRate = 5, loadRate = 2*fastRate;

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
  private loadX = 0;
  private loadZ = 0;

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
  update(enabled: boolean, x: number, z: number, dt: number) {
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
      this.loadX = this.loadZ = 0;
      return;
    }
    const elapsed = MathUtils.clamp(dt,0,.1);
    const fast = Math.exp(-fastRate*elapsed);
    const slow = Math.exp(-slowRate*elapsed);
    // Give the trunk a short response time so even a collision can't
    // reverse the bank instantly. Integrate load' = loadRate*(fast-slow-load)
    // over both velocity curves, keeping the same response at any rate.
    const settle = fast*fast;
    const fastWeight = loadRate/(loadRate-fastRate)*(fast-settle);
    const slowWeight = loadRate/(loadRate-slowRate)*(slow-settle);
    this.loadX = this.loadX*settle + (this.fastX-x)*fastWeight - (this.slowX-x)*slowWeight;
    this.loadZ = this.loadZ*settle + (this.fastZ-z)*fastWeight - (this.slowZ-z)*slowWeight;
    this.fastX += (x-this.fastX)*(1-fast);
    this.fastZ += (z-this.fastZ)*(1-fast);
    this.slowX += (x-this.slowX)*(1-slow);
    this.slowZ += (z-this.slowZ)*(1-slow);
    const dx = this.loadX, dz = this.loadZ;
    const change = Math.hypot(dx,dz);
    if (change < .002) return;
    const lean = .14*Math.tanh(change*.32);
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
