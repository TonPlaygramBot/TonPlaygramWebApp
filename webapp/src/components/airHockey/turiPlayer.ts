import * as THREE from 'three';
import { disposeOwnedDetailedActor } from '../../games/shared/disposeOwnedDetailedActor.mjs';
import { humanoidBones, normalizePlayableHuman, solveHumanoidLimb } from '../../games/tiranastreets/street-career/humanoidRig.mjs';
import { solveHumanoidGrip } from '../../games/tiranastreets/street-career/humanoidHands.mjs';
import { prepareHumanMaterials } from '../../games/tiranastreets/street-career/humanMaterials.mjs';

// The original Air Hockey arena uses its own world scale. All contacts below
// are expressed in that arena; the original avatar remains 1.78 metres tall.
export type RinkDimensions = {
  width: number; length: number; surfaceY: number; floorY?: number; outerLength?: number;
};

export class AirHockeyPlayer {
  readonly root: THREE.Group;
  readonly bones: Map<string, THREE.Bone>;
  private readonly rests = new Map<THREE.Bone, { position: THREE.Vector3; quaternion: THREE.Quaternion }>();
  private readonly feet = new Map<'left' | 'right', THREE.Vector3>();
  private readonly legLengths = new Map<'left' | 'right', number>();
  private readonly target = new THREE.Vector3();
  private readonly hip = new THREE.Vector3();
  private readonly legUpper = new THREE.Vector3();
  private readonly along = new THREE.Vector3(0, 0, -1);
  private readonly normal = new THREE.Vector3(0, -1, 0);
  // The cross product of the left metacarpals faces the opposite direction.
  private readonly leftNormal = new THREE.Vector3();
  private readonly leftAlong = new THREE.Vector3();
  private readonly ankles = new Map<THREE.Bone, THREE.Quaternion>();
  private readonly parentRotation = new THREE.Quaternion();
  private readonly neckBind = new THREE.Quaternion();
  private readonly gaze = new THREE.Euler(0, 0, 0, 'YXZ');
  private tracking = false;
  private minPitch = 0;
  private readonly unit: number;
  private readonly releaseMaterials: () => void;
  private readonly rail: number;
  private readonly side: number;
  private readonly stanceZ: number;
  private lastX = NaN;
  private lastZ = NaN;
  private lastY = NaN;
  private disposed = false;

  constructor(readonly model: THREE.Object3D, private readonly dimensions: RinkDimensions,
    maxAnisotropy = 4, rival?: string, mapped?: Map<string, THREE.Bone>) {
    this.side = rival ? -1 : 1;
    this.along.z = -this.side;
    this.root = normalizePlayableHuman(model, rival ? 1.76 : 1.78);
    this.root.name = rival ? 'air-hockey-' + rival + '-opponent' : 'air-hockey-turi-player';
    this.root.userData.characterId = rival ?? 'turi';
    this.unit = dimensions.width / 1.2;
    this.rail = (dimensions.outerLength ?? dimensions.length) / 2;
    this.root.scale.setScalar(this.unit);
    this.root.rotation.y = rival ? 0 : Math.PI;
    this.stanceZ = this.side * (this.rail + (rival ? .01 : .083) * this.unit);
    this.root.position.set(0, dimensions.floorY ?? dimensions.surfaceY - .90 * this.unit, this.stanceZ);
    this.root.updateMatrixWorld(true);
    this.bones = mapped ?? humanoidBones(this.root);
    this.bones.get('neck')?.getWorldQuaternion(this.neckBind);
    this.neckBind.premultiply(this.root.quaternion.clone().invert());
    for (const bone of this.bones.values()) this.rests.set(bone, {
      position: bone.position.clone(), quaternion: bone.quaternion.clone()
    });
    for (const side of ['left', 'right'] as const) {
      const foot = this.bones.get(side + 'foot');
      if (foot) {
        this.feet.set(side, this.root.worldToLocal(foot.getWorldPosition(new THREE.Vector3())));
        this.ankles.set(foot, foot.getWorldQuaternion(new THREE.Quaternion()));
      }
      const thigh = this.bones.get(side + 'upleg'), knee = this.bones.get(side + 'leg');
      if (foot && thigh && knee) {
        const a = thigh.getWorldPosition(new THREE.Vector3()), b = knee.getWorldPosition(new THREE.Vector3());
        this.legLengths.set(side, a.distanceTo(b) + b.distanceTo(foot.getWorldPosition(new THREE.Vector3())));
      }
    }
    this.releaseMaterials = prepareHumanMaterials(model, { maxAnisotropy });
    model.traverse(node => {
      if ((node as THREE.Mesh).isMesh) { node.frustumCulled = false; (node as THREE.Mesh).castShadow = true; }
    });
  }

  update(mallet: THREE.Object3D, knobHeight: number) {
    if (this.disposed) return;
    mallet.getWorldPosition(this.target);
    this.target.y += Math.max(0, knobHeight);
    if (this.lastX === this.target.x && this.lastY === this.target.y && this.lastZ === this.target.z) return;
    this.lastX = this.target.x; this.lastY = this.target.y; this.lastZ = this.target.z;
    for (const [bone, rest] of this.rests) {
      bone.position.copy(rest.position); bone.quaternion.copy(rest.quaternion);
    }
    // Move the stance only after using the arm's lateral reach. The hips
    // stay behind the rail for short returns. Bend at the waist for lunges.
    const {side, unit, rail} = this;
    const depth = (rail - side * this.target.z) / unit;
    const reach = THREE.MathUtils.clamp((depth - .14) / 1.05, 0, 1);
    // A wider local ready stance keeps the mallet clear of the near
    // shoulder in the over-table camera. Square up for a full lunge.
    this.root.position.x = side > 0
      ? this.target.x - (.19 + .21 * (1 - reach)) * unit
      : (this.target.x + .185 * unit) * (.84 + .16 * reach);
    // Squat and step back for near-rail saves so the hand doesn't fold
    // against a vertical forearm. Local touch can reach the centre line,
    // another mallet radius beyond the ordinary full-body reach.
    const retraction = .19 * (1 - reach) ** 2;
    const lunge = THREE.MathUtils.clamp(depth - 1.19, 0, .09);
    this.root.position.z = this.stanceZ + side * retraction * unit;
    this.root.updateMatrixWorld(true);
    const hips = this.bones.get('hips');
    if (hips?.parent) {
      hips.getWorldPosition(this.hip);
      this.hip.z = side * (rail + (.20 + retraction - .50 * reach - .8 * lunge) * unit);
      this.hip.y = this.dimensions.surfaceY + (.184 - .45 * retraction) * unit;
      hips.position.copy(hips.parent.worldToLocal(this.hip));
    }
    const flex = .67 + .805 * reach;
    this.minPitch = Math.max(.34, flex - .78);
    hips?.rotateX(flex * .68);
    this.bones.get('spine')?.rotateX(flex * .22);
    this.bones.get('spine1')?.rotateX(flex * .10);
    this.bones.get('neck')?.rotateX(.1 - .72 * reach);
    this.root.updateMatrixWorld(true);
    // Lower the pelvis as he leans so both planted feet stay inside the
    // measured leg reach. A sideways step moves the whole stance together.
    let lowerBy = 0;
    for (const [side, local] of this.feet) {
      const thigh = this.bones.get(side + 'upleg');
      if (!thigh) continue;
      const foot = this.root.localToWorld(this.hip.copy(local));
      const upper = thigh.getWorldPosition(this.legUpper);
      const length = (this.legLengths.get(side) || 0) * .985;
      const horizontal = (upper.x - foot.x) ** 2 + (upper.z - foot.z) ** 2;
      lowerBy = Math.max(lowerBy, upper.y - foot.y - Math.sqrt(Math.max(0, length * length - horizontal)));
    }
    if (hips?.parent && lowerBy > 0) {
      hips.getWorldPosition(this.hip); this.hip.y -= lowerBy;
      hips.position.copy(hips.parent.worldToLocal(this.hip));
      this.root.updateMatrixWorld(true);
    }
    solveHumanoidGrip(this.root, this.bones, 'right', this.target, this.along, this.normal, .65);
    // Balance from the free shoulder. A fixed palm on the end rail turns
    // the wrist backwards as the shoulder crosses it. Fan the arm out and
    // raise the hand through the lunge, curling the fingers towards the body.
    const shoulder = this.bones.get('leftarm');
    if (shoulder) {
      shoulder.getWorldPosition(this.target);
      this.target.x -= side * (.09 + .29 * reach ** 2) * unit;
      this.target.y -= (.30 - .25 * reach - .12 * reach ** 3) * unit;
      this.target.z -= side * (.26 + .04 * reach) * unit;
      this.leftAlong.set(side * (.15 - .69 * reach), .66 * reach, -side);
      this.leftNormal.set(-side, 0, 0);
      solveHumanoidGrip(this.root, this.bones, 'left', this.target, this.leftAlong, this.leftNormal, .5);
    }
    for (const [side, local] of this.feet) {
      this.target.copy(local); this.root.localToWorld(this.target);
      solveHumanoidLimb(this.root, this.bones, side, this.target, true);
      const foot = this.bones.get(side + 'foot');
      if (foot?.parent) {
        const inverse = foot.parent.getWorldQuaternion(this.parentRotation).invert();
        foot.quaternion.copy(inverse).multiply(this.ankles.get(foot)!);
      }
    }
    this.root.updateMatrixWorld(true);
  }

  // Follow the puck even when the mallet stops. Update only the neck
  // branch and preserve each skin's measured bind orientation and head roll.
  followPuck(puck: THREE.Vector3, elapsedMs = 0) {
    const neck = this.bones.get('neck');
    if (!neck?.parent || this.disposed) return;
    const delta = neck.getWorldPosition(this.target).sub(puck);
    const forward = Math.max(this.unit * .18, this.side * delta.z);
    const yaw = THREE.MathUtils.clamp(Math.atan2(this.side * delta.x, forward), -.68, .68);
    const pitch = THREE.MathUtils.clamp(Math.atan2(delta.y, Math.hypot(delta.x, forward)), this.minPitch, 1.08);
    const blend = this.tracking ? 1 - Math.exp(-elapsedMs / 95) : 1;
    this.tracking = true;
    this.gaze.x += (pitch - this.gaze.x) * blend;
    this.gaze.y += (yaw - this.gaze.y) * blend;
    const inverse = neck.parent.getWorldQuaternion(this.parentRotation).invert();
    neck.quaternion.setFromEuler(this.gaze).multiply(this.neckBind)
      .premultiply(this.root.quaternion).premultiply(inverse);
    neck.updateWorldMatrix(false, true);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent(); this.releaseMaterials();
    disposeOwnedDetailedActor(this.model);
  }
}

// Keep the original one-seat integration available to existing callers.
export { AirHockeyPlayer as AirHockeyTuriPlayer };
