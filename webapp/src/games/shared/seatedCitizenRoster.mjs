import { listArenaCharacters } from '../../config/arenaCivilianCharacters.mjs';
import { correctCasualWomanDepth } from './casualWomanMaterialDepth.mjs';
import { planSeatedDetails } from './seatedDetailBudget.mjs';

const receipts = {
  'neutral-detail-male-v1': () => import('./humanRigProfiles/neutral-detail-male-ab894360.rig.json'),
  'neutral-detail-female-v1': () => import('./humanRigProfiles/neutral-detail-female-7540d6ed.rig.json'),
  'neutral-detail-athletic-v1': () => import('./humanRigProfiles/neutral-detail-athletic-ac27945a.rig.json')
};

// Draw without replacement once per table so an asynchronous retry, a turn
// handoff or a camera change cannot swap an already seated player.
export function seatedCitizenRoster(slug, count, random) {
  const admitted = listArenaCharacters(slug, 'board-local-opponent');
  const pool = Object.keys(receipts).map(id => admitted.find(p => p.id === id)).filter(Boolean);
  if (random) {
    for (let i = 0; i < count && i < pool.length - 1; i++) {
      const j = i + Math.floor(random() * (pool.length - i));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  }
  return planSeatedDetails(pool, count);
}

// Only call for a scene-owned SHA/rig verified source, before any IK or scaling.
export async function prepareSeatedCitizen(root, profile) {
  const [{bindVerifiedHumanRig}, {default: manifest}] = await Promise.all([
    import('./humanRuntimeRig.mjs'), receipts[profile.id]()
  ]);
  const mapping = bindVerifiedHumanRig(root, manifest, profile.sha256);
  if (mapping.jointCount !== profile.joints) throw Error('Incomplete seated rig');
  if (profile.id === 'neutral-detail-female-v1' && !correctCasualWomanDepth(root)) {
    throw Error('Invalid seated material layout');
  }
}
