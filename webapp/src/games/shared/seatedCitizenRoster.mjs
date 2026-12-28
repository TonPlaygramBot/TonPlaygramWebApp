import { Box3 } from 'three';
import { finishCitizenSurfaces } from './tableHumanSurfaces.mjs';
import { listArenaCharacters } from '../../config/arenaCivilianCharacters.mjs';
import { correctCasualWomanDepth } from './casualWomanMaterialDepth.mjs';
import { planSeatedDetails } from './seatedDetailBudget.mjs';
import { loadArenaRigProfile } from './arenaRigProfiles.mjs';

// Draw without replacement once per table so an asynchronous retry, a turn
// handoff or a camera change cannot swap an already seated player.
export function seatedCitizenRoster(slug, count, random) {
  const pool = listArenaCharacters(slug, 'board-local-opponent');
  if (random) {
    for (let i = 0; i < count && i < pool.length - 1; i++) {
      const sample = random();
      if (!Number.isFinite(sample) || sample < 0 || sample >= 1) return [];
      const j = i + Math.floor(sample * (pool.length - i));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  }
  return planSeatedDetails(pool, count);
}

// Only call for a scene-owned SHA/rig verified source, before any IK or scaling.
export async function prepareSeatedCitizen(root, profile) {
  const [{bindVerifiedHumanRig}, manifest] = await Promise.all([
    import('./humanRuntimeRig.mjs'), loadArenaRigProfile(profile)
  ]);
  const mapping = bindVerifiedHumanRig(root, manifest, profile.sha256);
  if (mapping.jointCount !== profile.joints) throw Error('Incomplete seated rig');
  if (profile.id === 'neutral-detail-female-v1' && !correctCasualWomanDepth(root)) {
    throw Error('Invalid seated material layout');
  }
  finishCitizenSurfaces(root);
}

// Shoe weights include some shin influence. Measure the posed soles once
// per seat so a change in footwear does not move the hips or the table.
export function seatedSoleOffset(actor, floorY = 0) {
  const soles = new Box3();
  actor.updateWorldMatrix(true, true);
  actor.traverse(node => {
    if (node.isSkinnedMesh && node.material.name.startsWith('Human.shoes')) {
      soles.expandByObject(node, true);
    }
  });
  if (!Number.isFinite(soles.min.y)) throw Error('Missing seated shoes');
  return floorY - soles.min.y;
}
