import * as THREE from 'three';
import { effects, type begin } from './campaign.mjs';
import { waterContact } from './waterCycle.mjs';
import { createWetClothes } from './wetClothes';

type March = ReturnType<typeof begin>;
type Reaction = { wetUntil: number, start: number, side: number, wave?: March['hazards'][number] };

// The marchers read the same two floor markings as Turi. Stepping aside
// changes only their pose and formation, never the path of an objective.
export function createCrowdWater() {
  const drops = createWetClothes();
  const wet: THREE.Group[] = [];
  const reactions = new Map<THREE.Group, Reaction>();
  let run: March;
  function beginFrame(march: March, player?: THREE.Group) {
    if (march !== run) {
      reactions.clear();
      run = march;
    }
    wet.length = 0;
    if (player && (march.wet > 0 || march.session?.weather === 'rain' ||
        march.session?.director.event === 'rain')) wet.push(player);
  }

  function react(group: THREE.Group, reduced: boolean) {
    group.rotation.x = group.rotation.z = 0;
    if (!group.visible) return 0;
    let pose = reactions.get(group);
    const now = run.elapsed;
    for (const wave of run.hazards) {
      if (wave.type !== 'water') continue;
      const contact = waterContact(group.position, wave, effects.water);
      if (contact === 'dry') continue;
      if (!pose) {
        pose = { wetUntil: 0, start: -10, side: 1 };
        reactions.set(group, pose);
      }
      pose.wetUntil = now + 3.6;
      if (contact === 'slip' && wave !== pose.wave) {
        pose.wave = wave;
        pose.start = now;
        pose.side = group.position.x < wave.x ? -1 : 1;
      }
    }
    if (!pose || pose.wetUntil <= now) return 0;
    wet.push(group);
    const t = now - pose.start;
    if (reduced || t > 2.6) return 0;
    const stumble = Math.sin(Math.PI * Math.min(1, t / .94));
    group.rotation.x = .34 * stumble;
    group.rotation.z = -.14 * pose.side * stumble;
    return pose.side * 1.32 * THREE.MathUtils.smoothstep(t, 0, .67)
      * (1 - THREE.MathUtils.smoothstep(t, 1.13, 2.6));
  }
  return {
    group: drops.group, beginFrame, react,
    finish(reduced: boolean, sessionActors?: readonly THREE.Group[]) {
      // The simulation already resolves wet patches and slips for dynamic
      // agents. Render their beads without applying a second displacement.
      if (sessionActors) wet.push(...sessionActors);
      drops.update(run.elapsed, reduced, wet);
    }
  };
}
