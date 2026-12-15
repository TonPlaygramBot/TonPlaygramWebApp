import * as THREE from 'three';
import type { HumanEyeView } from './poolRoyalPlayerPose.ts';

/** Screen coordinates: dragging down lowers the view; dragging up stands up. */
export function royalCameraBlendFromDrag(blend: number, deltaY: number, height: number): number {
  const travel = THREE.MathUtils.clamp(height * 0.4 || 240, 120, 360);
  return THREE.MathUtils.clamp(blend - deltaY / travel, 0, 1);
}

/** Freeze the selected standing/intermediate/cue view, not just the raw eye pose. */
export function captureRoyalPlayerView(
  camera: THREE.PerspectiveCamera | null,
  target: THREE.Vector3 | null,
  world: THREE.Object3D,
  fallback: HumanEyeView | null
): HumanEyeView | null {
  if (!camera || !target) return fallback;
  return {
    position: world.worldToLocal(camera.getWorldPosition(new THREE.Vector3())),
    target: world.worldToLocal(target.clone()),
    blend: 1,
    fov: camera.fov,
    zoom: camera.zoom
  };
}

export const ROYAL_PLAYER_SHOT_FOV = 66;
export const ROYAL_CUE_BALL_SCREEN_Y = -0.28;

/** A cue-line player view, independent of orbit cameras and character assets. */
export function royalCueLineView(ball: THREE.Vector3, forward: THREE.Vector3,
  cueLength: number, ballRadius: number): HumanEyeView {
  const direction = forward.clone().setY(0).normalize();
  if (!Number.isFinite(direction.lengthSq()) || direction.lengthSq() < 1e-8) direction.set(0, 0, 1);
  const distance = Math.max(cueLength * .7, ballRadius * 8);
  const height = ballRadius * 4;
  const position = ball.clone().addScaledVector(direction, -distance);
  position.y += height;
  // Keep the ball at 64% down the phone display, leaving room for the cue
  // below and the shot ahead. Changing aim never introduces a lateral offset.
  const framingAngle = Math.atan(-ROYAL_CUE_BALL_SCREEN_Y *
    Math.tan(THREE.MathUtils.degToRad(ROYAL_PLAYER_SHOT_FOV / 2)));
  const pitch = Math.atan2(-height, distance) + framingAngle;
  const gaze = direction.clone().multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch));
  return {
    position,
    target: position.clone().addScaledVector(gaze, Math.hypot(distance, height)),
    blend: 1,
    fov: ROYAL_PLAYER_SHOT_FOV,
    zoom: 1
  };
}

/** Sample the rendered ball rather than the simulation centre. Placement
 * and overhead views retain their own camera until the player resumes aim. */
export function royalAimView(
  cue: { active: boolean; mesh: THREE.Object3D } | null,
  aim: THREE.Vector2, world: THREE.Object3D, length: number, radius: number
): HumanEyeView | null {
  if (!cue?.active || !cue.mesh?.parent || !cue.mesh.visible) return null;
  const centre = world.worldToLocal(cue.mesh.getWorldPosition(new THREE.Vector3()));
  return royalCueLineView(centre, new THREE.Vector3(aim.x, 0, aim.y), length, radius);
}
