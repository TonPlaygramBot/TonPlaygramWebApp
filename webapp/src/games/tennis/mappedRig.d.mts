import type { Object3D } from 'three';
import type { VerifiedHumanRig } from '../shared/humanRuntimeRig.mjs';

/** Lazily bind the verified detail profile, or retain the existing fallback. */
export function loadTennisMappedRig(
  model: Object3D,
  verifiedProfile?: { id: string; sha256: string } | null
): Promise<VerifiedHumanRig | undefined>;
