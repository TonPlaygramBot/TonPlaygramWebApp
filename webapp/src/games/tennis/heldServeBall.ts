import * as THREE from 'three';
import { BALL_RADIUS, type MatchState } from './engine';
import { detailedTennisProfile } from './detailedLocalActor.mjs';

// Presentation only: the caller passes the verified active actor identity.
// No position, velocity, input, serve palm or simulation state is modified.
export function heldServeBallClearance(actorAsset?: string): number {
  if (!actorAsset) return .048;
  return detailedTennisProfile(actorAsset)?.clearance ?? .048;
}

export function placeHeldServeBall(
  position: THREE.Vector3,
  scratch: THREE.Vector3,
  palm: { center: THREE.Vector3; normal: THREE.Vector3 } | undefined,
  actorAsset: string | undefined,
  scale: number,
  state: Pick<MatchState,'phase'|'time'|'phaseAt'>
) {
  if (!palm || (state.phase !== 'serve' && state.phase !== 'toss')) return;
  const grip = state.phase === 'serve' ? 1 : 1-THREE.MathUtils.smoothstep(state.time-state.phaseAt,.04,.15);
  if (grip > 0) {
    const held = scratch.copy(palm.center).addScaledVector(
      palm.normal, BALL_RADIUS*scale+heldServeBallClearance(actorAsset));
    position.lerp(held,grip);
  }
}
