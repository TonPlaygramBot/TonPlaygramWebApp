import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { humanoidBones, normalizePlayableHuman, solveHumanoidLimb } from '../humanoidRig.mjs';
import { curlHumanoidFingers } from '../humanoidHands.mjs';

// The two original citizen jackets share the same topology. These detached
// components are the lapel flower, bow and knot. If an asset is repacked,
// retain the complete jacket instead of cutting unfamiliar triangles.
function workJacket(source: T.BufferGeometry) {
  const index = source.index?.array;
  if (!(index instanceof Uint16Array) || index.length !== 10257) return;
  let signature = 2166136261;
  for (const vertex of index) signature = Math.imul(signature ^ vertex, 16777619);
  if ((signature >>> 0) !== 0xd6ce10bc) return;
  const surface = source.clone();
  const kept = new Uint16Array(index.length - 582 * 3);
  let offset = 0;
  for (const [start, end] of [[144, 2865], [3219, 3283], [3367, 3419]]) {
    kept.set(index.subarray(start * 3, end * 3), offset);
    offset += (end - start) * 3;
  }
  surface.setIndex(new T.BufferAttribute(kept, 1));
  return surface;
}

function prepareAttendant(model: T.Object3D, working: boolean) {
  const root = normalizePlayableHuman(model, 1.74);
  const bones = humanoidBones(model);
  if (working) return { root, bones, pose() {} };
  // Solve once in the unparented, +Z-facing shop frame. The shop itself can
  // subsequently move/turn without feeding world coordinates back into IK.
  solveHumanoidLimb(root, bones, 'left', new T.Vector3(0.27, 0.93, 0.04));
  solveHumanoidLimb(root, bones, 'right', new T.Vector3(-0.27, 0.93, 0.05));
  curlHumanoidFingers(root, bones, 'left', new T.Vector3(-1, 0, 0), 0.22);
  curlHumanoidFingers(root, bones, 'right', new T.Vector3(1, 0, 0), 0.17);
  const upper = bones.get('rightarm')!,
    forearm = bones.get('rightforearm')!;
  const restUpper = upper.quaternion.clone(),
    restForearm = forearm.quaternion.clone();
  solveHumanoidLimb(root, bones, 'right', new T.Vector3(-0.31, 1.42, 0.21));
  const greetUpper = upper.quaternion.clone(),
    greetForearm = forearm.quaternion.clone();
  const head = bones.get('head')!,
    chest = bones.get('spine1')!;
  const neck = bones.get('neck'), hand = bones.get('righthand');
  const restNeck = neck?.quaternion.clone(), restHand = hand?.quaternion.clone();
  const restHead = head.quaternion.clone(),
    restChest = chest.quaternion.clone();
  return {
    root,
    bones,
    pose(look: number, breath: number, greeting: number, wave = 0, pitch = 0) {
      upper.quaternion.slerpQuaternions(restUpper, greetUpper, greeting);
      forearm.quaternion.slerpQuaternions(restForearm, greetForearm, greeting);
      chest.quaternion.copy(restChest);
      chest.rotateX(breath);
      // Keep the total gaze angle. Share it with the neck and avoid
      // accumulating wrist rotation when a greeting is interrupted.
      if (neck && restNeck) {
        neck.quaternion.copy(restNeck);
        neck.rotateY(look * 0.19);
      }
      if (hand && restHand) {
        hand.quaternion.copy(restHand);
        hand.rotateZ(wave);
      }
      head.quaternion.copy(restHead);
      head.rotateY(neck ? look * 0.81 : look);
      head.rotateX(0.095 * greeting + pitch);
    }
  };
}

/** Local, visual-only clerk. SharedHumans owns the GLBs and their load queue. */
export class BusinessAttendant {
  readonly group = new T.Group();
  private readonly skins = new Set<T.Skeleton>();
  private rig?: ReturnType<typeof prepareAttendant>;
  private retry = 0;
  private elapsed = 0;
  private tick = 0;
  private look = 0;
  private greetingAge = 2;
  private greetingCooldown = 0;
  private wasClose = false;
  private wasReduced?: boolean;
  private dead = false;
  private uniform?: T.MeshStandardMaterial;
  private jacket?: T.BufferGeometry;

  constructor(
    private readonly source: (index: number) => T.Object3D | undefined,
    private readonly seed: number,
    private readonly work?: (
      root: T.Group,
      bones: Map<string, T.Bone>,
      elapsed: number,
      x: number,
      z: number
    ) => void,
    private readonly workShirt?: number,
    private readonly role: 'clerk' | 'shopper' = 'clerk'
  ) {
    this.group.name = 'Business attendant';
    this.group.visible = false;
  }

  update(x: number, z: number, dt: number, reduced: boolean): boolean {
    if (this.dead) return false;
    if (!this.rig) {
      this.retry -= dt;
      if (this.retry > 0) return false;
      this.retry = 0.25;
      try {
        const asset = this.source(this.seed & 1);
        if (!asset) return false;
        const model = clone(asset);
        // The two citizen outfits share a pale tan trouser map. Give the
        // browsing visitor a contrasting denim tint on a private material.
        const shopper = this.role === 'shopper';
        const tint = shopper ? 0x527495 : this.workShirt;
        model.traverse((o) => {
          if (!(o instanceof T.SkinnedMesh)) return;
          this.skins.add(o.skeleton);
          if (
            tint !== undefined &&
            !this.uniform &&
            o.material instanceof T.MeshStandardMaterial &&
            o.material.name.includes(shopper ? 'Outfit_Bottom' : 'Outfit_Top')
          ) {
            this.uniform = o.material.clone();
            this.uniform.color.setHex(tint);
            o.material = this.uniform;
            if (!shopper) this.jacket = workJacket(o.geometry);
            if (this.jacket) o.geometry = this.jacket;
          }
        });
        this.rig = prepareAttendant(model, !!this.work);
        this.group.add(this.rig.root);
        this.group.visible = true;
      } catch {
        // A malformed optional rig should not prevent entry or retry every frame.
        this.dispose();
        return false;
      }
    }
    if (reduced) {
      if (this.wasReduced) return false;
      this.wasReduced = true;
      this.tick = 0;
      if (this.work) this.work(this.rig.root, this.rig.bones, this.elapsed, x, z);
      else this.rig.pose(0, 0, 0, 0, this.role === 'shopper' ? 0.18 : 0);
      return true;
    }

    // Acknowledge an approaching customer once. Hysteresis and a cooldown
    // keep small movements near the counter from repeatedly triggering a wave.
    const distanceSq = x * x + z * z;
    const close = z > 0 && distanceSq < (this.wasClose ? 25 : 16);
    this.tick += Math.min(dt, 0.15);
    // Retain sub-frame time. Rounding each sample up independently cut
    // 20 Hz to 15 Hz at a 30 Hz draw cap, and 18 Hz on a 90 Hz display.
    const interval = this.work ? 1 / 24 : close ? 1 / 20 : 1 / 10;
    const due = Math.floor((this.tick + 1e-9) / interval);
    if (this.wasReduced === false && !due) return false;
    const step = this.wasReduced === false ? due * interval : this.tick;
    this.tick = Math.max(0, this.tick - step);
    this.wasReduced = false;
    this.elapsed += step;
    if (this.work) {
      this.work(this.rig.root, this.rig.bones, this.elapsed, x, z);
      return true;
    }
    const phase = this.elapsed + (this.seed & 63);
    const arrived = close && !this.wasClose;
    this.wasClose = close;
    if (this.role === 'shopper') {
      // Browse two shelf heights with a pause between glances. A customer
      // looking at the stock should not wave through it like a second clerk.
      const cycle = phase % 7;
      const lower = T.MathUtils.smoothstep(cycle, 0.4, 1.1) - T.MathUtils.smoothstep(cycle, 3.1, 3.9);
      const scan = 0.24 * Math.sin(phase * 0.92);
      this.rig.pose(scan, 0.012 * Math.sin(1.65 * phase), 0, 0, 0.09 + 0.36 * lower);
      return true;
    }
    this.greetingAge += step;
    this.greetingCooldown -= step;
    if (arrived && this.greetingCooldown <= 0) {
      this.greetingAge = 0;
      this.greetingCooldown = 9;
    }
    const target = close ? T.MathUtils.clamp(Math.atan2(x, z), -0.52, 0.52) : 0.19 * Math.sin(0.75 * phase);
    this.look = T.MathUtils.damp(this.look, target, 5, step);
    const greeting =
      T.MathUtils.smoothstep(this.greetingAge, 0.12, 0.72) *
      (1 - T.MathUtils.smoothstep(this.greetingAge, 1, 1.77));
    const wave = greeting * 0.13 * Math.sin(10 * (this.greetingAge - 0.59));
    this.rig.pose(this.look, 0.012 * Math.sin(1.65 * phase), greeting, wave);
    return true;
  }

  dispose() {
    this.dead = true;
    this.group.visible = false;
    this.group.removeFromParent();
    this.group.clear();
    this.rig = undefined;
    for (const skin of this.skins) skin.dispose();
    this.skins.clear();
    this.uniform?.dispose();
    this.uniform = undefined;
    this.jacket?.dispose();
    this.jacket = undefined;
  }
}
