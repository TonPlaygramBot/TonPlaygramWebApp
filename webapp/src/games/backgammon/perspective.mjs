import { MathUtils, Vector3 } from 'three';
import { DUEL_METRES } from '../chess/duelDimensions.mjs';
import { BED, BAR, DISC, OFF, checkerPosition, pointAt } from './layout.mjs';

// Match the framed Chess board across its widest edge. Keep the folding
// case at 5:4 and all pick rays, dice, labels and chips in its local units.
export const BOARD_SCALE = DUEL_METRES.caseWidth / 1.4;

export function fitCamera(camera, width, height, angle) {
  // Both seats are already oriented towards local point 1 by the board.
  // Stay over the near seat but high enough to see across the folded case.
  // Keep the local arms in view, clipping the head behind the forearms.
  camera.near = angle === 0 ? 0.82 : 0.025;
  if (angle === 0) {
    // Leave room above the other seat in portrait. Blend back toward the
    // case in landscape, where the vertical limit is the board itself.
    const portrait = MathUtils.smoothstep(height / width, 1, 1.36);
    camera.position.set(0, 1.28 - 0.11 * portrait, 1.21);
    camera.lookAt(0, 0.045, 0.15 - 0.285 * portrait);
  } else {
    const pitch = MathUtils.degToRad(angle === 1 ? 86 : 53);
    camera.position.set(0, 3.35 * Math.sin(pitch), 3.35 * Math.cos(pitch));
    camera.lookAt(0, 0.04, angle === 1 ? 0 : -0.105);
  }
  camera.aspect = width / height;
  camera.fov = 60;
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  // Fit the projected case, including the highest possible stack on the bar.
  const corner = new Vector3();
  let bound = 0;
  for (const x of [-0.713, 0.713])
    for (const z of [-0.57, 0.57])
      for (const y of [0, 0.132]) {
        corner.set(x, y, z).multiplyScalar(BOARD_SCALE).project(camera);
        bound = Math.max(bound, Math.abs(corner.x), Math.abs(corner.y));
      }
  camera.fov = MathUtils.radToDeg(2 * Math.atan((bound * Math.tan(Math.PI / 6)) / 0.92));
  camera.updateProjectionMatrix();
}

// Convert the world-space ray back to the board's units. A shallow viewing
// angle makes a tall stack project into a different file at felt height.
export function pickPoint({ ray }, seat, game) {
  const { origin, direction } = ray;
  if (direction.y >= -1e-7) return null;
  const offset = (y) => (y - origin.y / BOARD_SCALE) / direction.y;
  const x = origin.x / BOARD_SCALE;
  const z = origin.z / BOARD_SCALE;
  if (game) {
    let nearest = Infinity;
    let hit = null;
    function stack(p, owner, count) {
      for (let i = 0; i < count; i++) {
        const [cx, cy, cz] = checkerPosition(seat, owner, p, i);
        const t = offset(cy + DISC * 0.45);
        if (t < 0 || t >= nearest) continue;
        const dx = x + t * direction.x - cx;
        const dz = z + t * direction.z - cz;
        if (dx * dx + dz * dz <= 0.044 ** 2) {
          nearest = t;
          hit = p;
        }
      }
    }
    game.points.forEach((n, p) => stack(p, n > 0 ? 0 : 1, Math.abs(n)));
    for (const owner of [0, 1]) stack(BAR, owner, game.bar[owner]);
    if (hit !== null) return hit;
  }
  const t = offset(BED + 0.018);
  if (t < 0) return null;
  const point = pointAt(seat, x + t * direction.x, z + t * direction.z);
  // Both the raised center bar and bearing tray stand above the felt.
  if (point === null) {
    const bar = offset(BED + 0.029 + DISC);
    if (pointAt(seat, x + bar * direction.x, z + bar * direction.z) === BAR) return BAR;
  }
  if (point === OFF || point === null) {
    const tray = offset(BED + 0.029);
    return pointAt(seat, x + tray * direction.x, z + tray * direction.z) === OFF ? OFF : null;
  }
  return point;
}
