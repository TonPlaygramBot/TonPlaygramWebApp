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
  cueLength: number, ballRadius: number, eyes?: THREE.Vector3, lowering = 0): HumanEyeView {
  const direction = forward.clone().setY(0).normalize();
  if (!Number.isFinite(direction.lengthSq()) || direction.lengthSq() < 1e-8) direction.set(0, 0, 1);
  let distance = Math.max(cueLength * .7, ballRadius * 8);
  let height = ballRadius * 4;
  // The final lens sits at eye height and rotates the eye-to-white vector
  // onto the shaft. Ease into that height and range as the cue lowers,
  // keeping the white's pixel fixed instead of interpolating camera angles.
  if (eyes && lowering > 0) {
    const range = Math.hypot(eyes.x - ball.x, eyes.z - ball.z);
    if (range > 1e-6 && Number.isFinite(range + eyes.y)) {
      const amount = THREE.MathUtils.smoothstep(lowering, .25, 1);
      distance = THREE.MathUtils.lerp(distance, range, amount);
      height = THREE.MathUtils.lerp(height, eyes.y - ball.y, amount);
    }
  }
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

/** The final grip and spine solve moves the eyes in table space. Apply it
 * to a dedicated render lens and leave the user's orbit intact. */
export function applyBilliardPlayerView(
  source: THREE.PerspectiveCamera, lens: THREE.PerspectiveCamera,
  table: THREE.Object3D, view: HumanEyeView, standing: number,
  ball?: THREE.Vector3, forward?: THREE.Vector3, address = 0
) {
  const amount = THREE.MathUtils.smoothstep(standing, 0, 1);
  const position = view.position.clone();
  const target = view.target.clone();
  if (!(position.distanceToSquared(target) > 1e-10) || amount === 1) return source;
  // The bridge is off-centre on a right-handed stance. As the cue comes
  // down, sight along its axis at the player's actual eye height and range.
  // Rotating both points about the white preserves its screen pixel.
  if (ball && forward && address > 0) {
    const dx = ball.x - position.x, dz = ball.z - position.z;
    const turn = Math.atan2(dz * forward.x - dx * forward.z, dx * forward.x + dz * forward.z) * address;
    const c = Math.cos(turn), s = Math.sin(turn);
    const tx = target.x - ball.x, tz = target.z - ball.z;
    position.x = ball.x - dx * c - dz * s;
    position.z = ball.z + dx * s - dz * c;
    target.x = ball.x + tx * c + tz * s;
    target.z = ball.z - tx * s + tz * c;
  }
  lens.copy(source, false);
  lens.position.copy(table.localToWorld(position));
  lens.up.set(0, 1, 0);
  lens.lookAt(table.localToWorld(target));
  if (amount > 0) {
    lens.position.lerp(source.position, amount);
    lens.quaternion.slerp(source.quaternion, amount);
  }
  lens.fov = THREE.MathUtils.lerp(view.fov ?? ROYAL_PLAYER_SHOT_FOV, source.fov, amount);
  lens.zoom = THREE.MathUtils.lerp(view.zoom ?? 1, source.zoom, amount);
  lens.updateProjectionMatrix();
  lens.updateMatrixWorld(true);
  return lens;
}
