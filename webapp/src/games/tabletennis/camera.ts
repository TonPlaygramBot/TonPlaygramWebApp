import * as THREE from 'three';
import { fingerDirection } from '../tennis/camera';
import { TABLE_HEIGHT } from './engine';

export const SCENE_SCALE = { playerHeight: 1.75 };
export function tableCamera(
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  player = { x: 0, z: 1.7 }
) {
  const aspect = width / height;
  // Eye height remains human-sized. Widen the vertical lens on portrait screens
  // instead of moving the player several metres away from their table.
  const fov = THREE.MathUtils.radToDeg(
    2 *
      Math.atan(
        Math.tan(THREE.MathUtils.degToRad(58 / 2)) / Math.min(1, aspect)
      )
  );
  camera.up.set(0, 1, 0);
  const lensChanged = camera.aspect !== aspect || camera.fov !== fov || camera.near !== 0.06;
  if (lensChanged) {
    camera.aspect = aspect;
    camera.fov = fov;
    camera.near = 0.06;
    camera.updateProjectionMatrix();
  }
  // Keep the elbow crop outside the portrait frame in the ready pose.
  // The same camera projects the ball and unprojects screen touches.
  camera.position.set(player.x, 1.62, player.z + 0.21);
  camera.lookAt(player.x * 0.22, 0.92, -0.4);
  camera.updateMatrixWorld();
}
export function tableFingerDirection(
  camera: THREE.PerspectiveCamera,
  stage: THREE.Group,
  anchor: { x: number; y: number; z: number },
  dx: number,
  dy: number
) {
  stage.updateWorldMatrix(true, false);
  const world = stage.localToWorld(
    new THREE.Vector3(anchor.x, anchor.y, anchor.z)
  );
  const heading = fingerDirection(camera, world, dx, dy);
  if (!heading) return null;
  const local = new THREE.Vector3(heading.x, 0, heading.z).transformDirection(
    stage.matrixWorld.clone().invert()
  );
  const norm = Math.hypot(local.x, local.z);
  return { x: local.x / norm, z: local.z / norm };
}
/** Intersect the screen tap with the table plane in the current player's view. */
export function tableTapPoint(
  camera: THREE.PerspectiveCamera,
  stage: THREE.Group,
  screen: THREE.Vector2
) {
  stage.updateWorldMatrix(true, false);
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(screen, camera);
  const ray = raycaster.ray.applyMatrix4(stage.matrixWorld.clone().invert());
  const point = ray.intersectPlane(
    new THREE.Plane(new THREE.Vector3(0, 1, 0), -TABLE_HEIGHT),
    new THREE.Vector3()
  );
  return point ? { x: point.x, z: point.z } : null;
}
/** Pixel-to-floor displacement in the actual displayed camera, for dragging the player. */
export function tableFingerOffset(
  camera: THREE.PerspectiveCamera,
  stage: THREE.Group,
  anchor: { x: number; y: number; z: number },
  dx: number,
  dy: number,
  width: number,
  height: number,
  player = { x: 0, z: 1.7 }
) {
  stage.updateWorldMatrix(true, false);
  const project = (x: number, z: number) =>
    stage.localToWorld(new THREE.Vector3(x, anchor.y, z)).project(camera);
  const p = project(anchor.x, anchor.z),
    px = project(anchor.x + 0.001, anchor.z),
    pz = project(anchor.x, anchor.z + 0.001);
  const a = ((px.x - p.x) * width) / 2,
    b = ((pz.x - p.x) * width) / 2,
    c = (-(px.y - p.y) * height) / 2,
    d = (-(pz.y - p.y) * height) / 2;
  const determinant = a * d - b * c;
  if (Math.abs(determinant) < 1e-12) return { x: 0, z: 0 };
  return {
    x: ((dx * d - b * dy) / determinant) * 0.001,
    z: ((a * dy - dx * c) / determinant) * 0.001
  };
}
