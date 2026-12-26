import * as THREE from 'three';
import { BALL_RADIUS, side, type Seat } from './engine';
import { courtPlacement, SERVICE } from '../../../../shared/tennis/court';

export const CAMERA_VIEWS = {
  close: 'Close',
  eyes: 'POV',
  wide: 'Wide'
} as const;
export type CameraView = keyof typeof CAMERA_VIEWS;

export function tapPlacement(
  camera: THREE.PerspectiveCamera,
  seat: Seat,
  u: number,
  v: number,
  height = 0
) {
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(2 * u - 1, 1 - 2 * v), camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -height);
  const point = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
  return point && courtPlacement(point.x, point.z, seat);
}

/** All views face the opposite baseline from the local player's end. */
export function playerCamera(
  camera: THREE.PerspectiveCamera,
  seat: Seat,
  player: { x: number; z: number },
  dt = 1,
  view: CameraView = 'close'
) {
  camera.up.set(0, 1, 0);
  const sign = side(seat);
  // A fixed vertical field narrows the playable width as phones get taller.
  // Set a horizontal floor per view. Keep the lens fixed throughout a rally,
  // so a sidestep or an approaching ball never zooms under a moving finger.
  // A short, wide court leaves extra side room. Tighten only the follow
  // lens there; portrait and the two other views keep their authored framing.
  const compactFollow = view === 'close' && camera.aspect >= 1.6;
  const vertical = view === 'eyes' ? 72 : view === 'wide' ? 55 : compactFollow ? 56 : 60;
  const horizontal = view === 'eyes' ? 64 : view === 'wide' ? 41 : 49.5;
  const fov = Math.max(vertical, THREE.MathUtils.radToDeg(
    2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(horizontal / 2)) / camera.aspect)
  ));
  if (view === 'eyes') {
    // Follow the rendered player's position at eye height, without head bob.
    camera.position.set(player.x, 1.66, player.z - sign * 0.16);
    // Follow the court centre at the opposite service line. Maintain the
    // same pitch when the player approaches the net or changes lanes.
    const distance = Math.hypot(player.x, camera.position.z + sign * SERVICE);
    camera.lookAt(0, 1.66 - distance * (0.71 / 12), -sign * SERVICE);
  } else if (view === 'wide') {
    camera.position.set(0, 14, sign * (camera.aspect < 0.85 ? 25 : 22));
    camera.lookAt(0, 0, 0);
  } else {
    // Limit follow lag when sprinting diagonally or resetting after a point.
    const blend = 1 - Math.exp(-dt * 9);
    const depth = Math.max(7, Math.abs(player.z)) + (compactFollow ? 4.85 : 5.20);
    const x = THREE.MathUtils.clamp(
      THREE.MathUtils.lerp(camera.position.x, player.x, blend),
      player.x - 0.45, player.x + 0.45
    );
    const z = THREE.MathUtils.clamp(
      THREE.MathUtils.lerp(camera.position.z * sign, depth, blend),
      depth - 0.55, depth + 0.55
    );
    camera.position.set(x, 3.4, z * sign);
    const focus = 4.5;
    const distance = Math.hypot(x, z + focus);
    // In portrait at the net, keep the far player's outside arm in frame
    // on a wide chase. Use the smoothed follow position so the lens and
    // touch projection stay continuous through the turn.
    const sideline = THREE.MathUtils.smoothstep(Math.abs(x), 3.2, 5.2);
    const nearNet = 1 - THREE.MathUtils.smoothstep(z, 12.75, 16.5);
    const portrait = 1 - THREE.MathUtils.smoothstep(camera.aspect, .75, 1);
    const aimX = x * (.26 - .08 * sideline * nearNet * portrait);
    camera.lookAt(aimX, 3.4 - distance * .275, -sign * focus);
  }
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
}

/**
 * Screen-space bounds for the rendered ball, in CSS pixels. Reuse one
 * sample so the marker follows the same interpolated position as the mesh.
 */
export class BallProjection {
  private readonly local = new THREE.Vector3();
  scale = 1;
  x = 0;
  y = 0;
  angle = 0;

  outside(
    camera: THREE.PerspectiveCamera,
    ball: THREE.Vector3,
    width: number,
    height: number
  ) {
    const local = this.local.copy(ball).applyMatrix4(camera.matrixWorldInverse);
    const lens = camera.projectionMatrix.elements;
    const depth = -local.z;
    // Keep a distant rally ball legible on phones without changing its
    // physical radius, the shadow, or the line-review representation.
    const diameter = BALL_RADIUS * lens[5] * height;
    this.scale = THREE.MathUtils.clamp(5 * depth / Math.max(1, diameter), 1, 2);
    const x = local.x * lens[0];
    // A perspective divide would reverse left and right behind the player.
    // Point back down the screen instead, preserving the actual side.
    const y = (depth < camera.near ? Math.min(-camera.near, depth) : local.y) * lens[5];
    const span = Math.max(Math.abs(x), Math.abs(y));
    if (depth >= camera.near && span <= depth) return false;
    this.x = width / 2 + (width / 2 - 21) * (x / span);
    // Clear the score call at the top and the thumb controls at the bottom.
    this.y = height / 2 - (height / 2 - (y > 0 ? 54 : 28)) * (y / span);
    this.angle = Math.atan2(-y, x * camera.aspect);
    return true;
  }
}

/** A predicted contact may be behind the current camera when the player must
 * run back, or above the horizontal plane in eye view. Use a visible stable
 * forward anchor instead of reversing finger directions across the lens. */
export function swipeProjectionAnchor(camera:THREE.PerspectiveCamera,view:CameraView,seat:Seat,player:{x:number;z:number},contact:{x:number;y:number;z:number}){
  const local=new THREE.Vector3(contact.x,contact.y,contact.z).applyMatrix4(camera.matrixWorldInverse);
  if(-local.z>=.75&&contact.y<camera.position.y-.12)return contact;
  return {x:player.x,y:1.2,z:player.z-(view==='eyes'?2:.35)*side(seat)};
}

/** Invert the projection's local Jacobian, preserving all four screen directions
 * and diagonal angles. Pixels are normalized uniformly, not per-axis. */
export function fingerDirection(
  camera: THREE.PerspectiveCamera,
  anchor: { x: number; y: number; z: number },
  dx: number,
  dy: number
) {
  if (Math.hypot(dx, dy) < 0.001) return null;
  const p = new THREE.Vector3(anchor.x, anchor.y, anchor.z).project(camera);
  const px = new THREE.Vector3(anchor.x + 0.001, anchor.y, anchor.z).project(
    camera
  );
  const pz = new THREE.Vector3(anchor.x, anchor.y, anchor.z + 0.001).project(
    camera
  );
  const a = (px.x - p.x) * camera.aspect,
    b = (pz.x - p.x) * camera.aspect;
  const c = -(px.y - p.y),
    d = -(pz.y - p.y);
  const determinant = a * d - b * c;
  if (Math.abs(determinant) < 1e-12) return null;
  const x = (dx * d - b * dy) / determinant,
    z = (a * dy - dx * c) / determinant;
  const length = Math.hypot(x, z);
  return { x: x / length, z: z / length };
}

