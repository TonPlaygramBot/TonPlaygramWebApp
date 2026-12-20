import { MathUtils, Quaternion, Vector3, type Bone, type Group } from 'three';
import { humanoidPalmPoint } from '../street-career/humanoidHands.mjs';
import type { ArcadePose } from './arcadePose';

// Carry is a property of this player, never the pooled actors or the
// simulation. Keep the last *displayed* joints so a second selection can
// interrupt a reach without jumping to either end of the previous one.
export function createTuriCarry(group: Group, hands: Map<string, Bone>) {
  const tracks = [...hands].filter(([name]) => /shoulder|arm|hand|^spine[12]$|^neck$|^head$/.test(name))
    .map(([,bone]) => ({ bone, last: bone.quaternion.clone(), from: new Quaternion(), raw: new Quaternion() }));
  const offset = new Vector3(), target = new Vector3();
  let selection = '', elapsed = 1, applied = false, delta = 0;

  function begin(dt: number, reset: boolean) {
    delta = dt;
    offset.set(0,0,0);
    // A mixer can skip unchanged tracks on a paused frame. Restore even
    // on stow, when there is no longer an arcade pose to restore for us.
    for (const {bone,last,raw} of tracks) {
      last.copy(bone.quaternion);
      if (applied) bone.quaternion.copy(raw);
    }
    applied = false;
    if (reset) {
      selection = '';
      elapsed = 1;
    }
  }

  function blend(state?: ArcadePose | null) {
    const action = state?.action;
    const kind = action?.kind ?? state?.selected ?? '';
    const next = state?.guard ? 'guard' : kind;
    if (next !== selection) {
      selection = next;
      elapsed = 0;
      for (const row of tracks) row.from.copy(row.last);
    }
    // Never delay a release or override the contact or fall animation.
    const duration = next ? .18 : .22;
    elapsed += delta;
    if (action) elapsed = Math.max(elapsed, action.age);
    if (state?.fall || state?.stun || state?.reaction || state?.reach) elapsed = 1;
    if (elapsed >= duration) return;
    const remaining = 1 - MathUtils.smoothstep(elapsed,0,duration);
    if (kind) group.worldToLocal(humanoidPalmPoint(hands,'right',target));
    for (const {bone,from,raw} of tracks) {
      raw.copy(bone.quaternion);
      bone.quaternion.slerp(from,remaining);
    }
    applied = true;
    if (kind) {
      // Props render in the street frame, including after a district rebase.
      // The camera, collision checks and projectile spawn keep the true aim.
      group.worldToLocal(humanoidPalmPoint(hands,'right',offset));
      offset.sub(target).applyQuaternion(group.quaternion);
    }
  }
  return { begin, blend, offset };
}
