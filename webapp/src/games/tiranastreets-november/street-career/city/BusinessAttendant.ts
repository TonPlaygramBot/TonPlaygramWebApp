import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { humanoidBones, normalizePlayableHuman, solveHumanoidLimb } from '../humanoidRig.mjs';
import { curlHumanoidFingers } from '../humanoidHands.mjs';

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
  const restHead = head.quaternion.clone(),
    restChest = chest.quaternion.clone();
  return {
    root,
    bones,
    pose(look: number, breath: number, greeting: number) {
      upper.quaternion.slerpQuaternions(restUpper, greetUpper, greeting);
      forearm.quaternion.slerpQuaternions(restForearm, greetForearm, greeting);
      chest.quaternion.copy(restChest);
      chest.rotateX(breath);
      head.quaternion.copy(restHead);
      head.rotateY(look);
      head.rotateX(0.095 * greeting);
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

  constructor(
    private readonly source: (index: number) => T.Object3D | undefined,
    private readonly seed: number,
    private readonly work?: (
      root: T.Group,
      bones: Map<string, T.Bone>,
      elapsed: number,
      x: number,
      z: number
    ) => void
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
        model.traverse((o) => {
          if (o instanceof T.SkinnedMesh) this.skins.add(o.skeleton);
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
      if (this.work) this.work(this.rig.root, this.rig.bones, this.elapsed, x, z);
      else this.rig.pose(0, 0, 0);
      return true;
    }

    // Acknowledge an approaching customer once. Hysteresis and a cooldown
    // keep small movements near the counter from repeatedly triggering a wave.
    const distanceSq = x * x + z * z;
    const close = z > 0 && distanceSq < (this.wasClose ? 25 : 16);
    this.tick += Math.min(dt, 0.15);
    if (this.wasReduced === false && this.tick < (this.work ? 1 / 24 : close ? 1 / 20 : 1 / 10)) return false;
    this.wasReduced = false;
    const step = this.tick;
    this.tick = 0;
    this.elapsed += step;
    if (this.work) {
      this.work(this.rig.root, this.rig.bones, this.elapsed, x, z);
      return true;
    }
    this.greetingAge += step;
    this.greetingCooldown -= step;
    if (close && !this.wasClose && this.greetingCooldown <= 0) {
      this.greetingAge = 0;
      this.greetingCooldown = 9;
    }
    this.wasClose = close;
    const phase = this.elapsed + (this.seed & 63);
    const target = close ? T.MathUtils.clamp(Math.atan2(x, z), -0.52, 0.52) : 0.19 * Math.sin(0.75 * phase);
    this.look = T.MathUtils.damp(this.look, target, 5, step);
    const greeting =
      T.MathUtils.smoothstep(this.greetingAge, 0.12, 0.72) *
      (1 - T.MathUtils.smoothstep(this.greetingAge, 1, 1.77));
    this.rig.pose(this.look, 0.012 * Math.sin(1.65 * phase), greeting);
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
  }
}
