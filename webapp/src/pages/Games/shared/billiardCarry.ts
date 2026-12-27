import * as THREE from 'three';
import { CFG } from './poolRoyalReferenceHuman.ts';
import type { fitBilliardGrip } from './billiardGrip.ts';
import { posePoolRoyalCue } from './createPoolRoyalCue.ts';
import type { PlayerSeat } from './PoolRoyalHumanPlayers.ts';

const UP = new THREE.Vector3(0, 1, 0);
const unit = CFG.humanScale;
const carryHeight = 1.26;

/** Keep the old line in the detached rig space while lifting, even after
 * the host has already aimed its hidden cue at the new white. */
export class BilliardCarry {
  readonly back = new THREE.Vector3();
  readonly tip = new THREE.Vector3();
  readonly center = new THREE.Vector3();
  readonly axis = new THREE.Vector3();
  private readonly hold = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private inset = 0;
  private extension = 0;
  sleeve = 0;
  radius = 0;
  private phase = 0;
  private initialized = false;
  weight = 0;

  // The body follows the same clock. This prevents the torso folding
  // over a still-upright shaft on slow frames and short re-aims.
  advance(dt: number, addressing: boolean, striking: boolean) {
    if (!this.initialized || striking) this.phase = addressing ? 1 : 0;
    else this.phase = THREE.MathUtils.clamp(this.phase + Math.min(dt, .05) * (addressing ? 1 / .42 : -1 / .32), 0, 1);
    this.initialized = true;
    this.weight = this.phase * this.phase * (3 - 2 * this.phase);
    return this.phase;
  }

  update(root: THREE.Vector3, yaw: number, walkT: number, speed: number,
    length: number, radius: number, railY: number, fit: ReturnType<typeof fitBilliardGrip>,
    shot?: { hold: THREE.Vector3; axis: THREE.Vector3; back: THREE.Vector3; extension: number; striking: boolean }) {
    if (shot) {
      this.hold.copy(shot.hold);
      this.direction.copy(shot.axis);
      this.extension = shot.extension;
      // Signed distance also covers grips behind the butt on the extension.
      this.inset = this.center.subVectors(shot.hold, shot.back).dot(shot.axis);
    }
    const w = this.weight;
    const swing = Math.sin(walkT * 6.2) * Math.min(1, speed / CFG.scale);
    this.center.set(.29, carryHeight + .014 * Math.abs(swing), -.31 + .04 * swing)
      .multiplyScalar(unit).applyAxisAngle(UP, yaw).add(root).lerp(this.hold, w);
    this.axis.set(.025, 1, -.13 + .038 * swing).normalize().applyAxisAngle(UP, yaw)
      .lerp(this.direction, 1 - (1 - w) ** 3).normalize();
    this.center.y += .08 * unit * Math.sin(Math.PI * w);
    const contact = fit?.(this.center, this.axis, radius, w);
    if (contact && w < 1) {
      this.center.copy(contact.center);
      this.axis.copy(contact.axis);
    }
    // Keep material under the fingers when the hand grips behind the
    // normal butt. The table's actual extension takes over at address.
    this.sleeve = this.extension * w;
    this.radius = radius;
    // On the inside of a turn the hand can pass over a cushion. Hold
    // closer to the butt, allowing for its rounded cap (1.2 shaft radii)
    // and a little clearance. Use the lowest carry height, so a swinging
    // hand never slides along the wood. The shot still owns its exact grip.
    const available = carryHeight * unit - railY - 2 * radius;
    const carryInset = Math.min(length * .28, Math.max(.09 * unit, available));
    const offset = THREE.MathUtils.lerp(carryInset, this.inset, w);
    this.back.copy(this.center).addScaledVector(this.axis, -offset);
    this.tip.copy(this.back).addScaledVector(this.axis, length);
  }
}

/** Only the table cue can aim, strike, be picked or appear in a replay.
 * Parked cues borrow its exact mesh and textures. Each seat has an independent
 * transform, and the same finish follows it between carry and address. */
export function createBilliardHolders(parent: THREE.Group, stick: THREE.Object3D,
  tip: THREE.Vector3, butt: THREE.Vector3, localSeat: PlayerSeat) {
  const body: THREE.Object3D | undefined = stick.userData.body ?? stick.children[0];
  if (!body) return;
  const shadow: THREE.Object3D | undefined = stick.userData.shadow;
  const band = new THREE.MeshStandardMaterial({ color: 0x165554, roughness: .36, metalness: .25 });
  let stripe: THREE.Mesh | undefined;
  body.traverse(child => { if (child.userData.isCueStripe) stripe = child as THREE.Mesh; });
  const finish = stripe?.material;
  const tube = new THREE.CylinderGeometry(1, 1, 1, 16).rotateX(Math.PI / 2);
  const carbon = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: .48, metalness: .2 });
  const sleeves = new Map<PlayerSeat, THREE.Mesh>();
  const holders = new Map<PlayerSeat, THREE.Object3D>();
  for (const seat of ['A', 'B'] as const) {
    const cue = body.clone(true);
    cue.traverse(node => {
      if (node.name === 'PoolRoyalOriginalCue') node.name = 'BilliardCarryWood';
      if (node.userData.isCueStripe && seat !== localSeat) (node as THREE.Mesh).material = band;
      node.raycast = () => {};
    });
    cue.name = 'BilliardCueInHand-' + seat;
    cue.userData.cueOwner = seat;
    const sleeve = new THREE.Mesh(tube, carbon);
    sleeve.name = 'BilliardCarrySleeve';
    sleeve.raycast = () => {};
    sleeve.visible = false;
    sleeves.set(seat, sleeve);
    cue.add(sleeve);
    cue.visible = false;
    parent.add(cue);
    holders.set(seat, cue);
  }

  const release = () => {
    body.visible = true;
    if (stripe && finish) stripe.material = finish;
    delete body.userData.cueOwner;
  };
  return {
    show(seat: PlayerSeat, carry: BilliardCarry, addressed: boolean) {
      const cue = holders.get(seat)!;
      cue.visible = !addressed;
      if (addressed) return;
      posePoolRoyalCue(cue, carry.back, carry.tip, tip, butt);
      const sleeve = sleeves.get(seat)!;
      sleeve.visible = carry.sleeve > 0;
      if (sleeve.visible) {
        const radius = carry.radius / cue.scale.x;
        const length = carry.sleeve / cue.scale.z;
        sleeve.scale.set(radius, radius, length);
        sleeve.position.copy(butt).z += length * .5;
      }
    },
    address(seat: PlayerSeat | null) {
      // Leave stick.visible, all stroke coordinates and input under host control.
      // syncCueShadow rebuilds the shadow on return to address.
      body.visible = !!seat;
      if (!seat && shadow) shadow.visible = false;
      if (stripe && finish) stripe.material = seat && seat !== localSeat ? band : finish;
      body.userData.cueOwner = seat;
    },
    release,
    dispose() {
      release();
      for (const cue of holders.values()) cue.removeFromParent();
      holders.clear();
      sleeves.clear();
      tube.dispose();
      carbon.dispose();
      band.dispose();
    }
  };
}
