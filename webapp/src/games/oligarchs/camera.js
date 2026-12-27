import { MathUtils } from 'three';

// Use the same 18 cm lift as Snake & Ladder. Frame the near corners from
// the player's eyes by adjusting the lens, never by moving the chair.
export function framePlayerView(camera, eye, look, scale) {
  camera.position.copy(eye);
  camera.position.y += 0.18;
  const height = camera.position.y - 0.045;
  const tilt = Math.atan2(height, eye.z - 0.16);
  const near = eye.z - 0.69;
  const depth = near * Math.cos(tilt) + height * Math.sin(tilt);
  const horizontal = (0.69 + Math.abs(eye.x)) / (depth * 0.97 * camera.aspect);
  const bottom = Math.tan(Math.atan2(height, near) - tilt) / 0.91;
  const top = Math.tan(tilt - Math.atan2(height - 0.09, eye.z + 0.69)) / 0.91;
  const fov = 2 * MathUtils.radToDeg(Math.atan(Math.max(horizontal, top, bottom) * scale));
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.rotation.set(look.pitch - tilt, Math.atan2(eye.x, eye.z - 0.16) - look.yaw, 0, 'YXZ');
  camera.updateMatrixWorld();
}
