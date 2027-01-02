import { MathUtils, Matrix4, Vector3, type Object3D, type PerspectiveCamera } from 'three';

const PORTRAIT_PLAY_ZOOM = 1.24;
const eased = MathUtils.smoothstep;
const viewFromTable = new Matrix4();
const anchor = new Vector3();

type Ball = { active: boolean; pos: { x: number; y: number }; mesh?: Object3D };
type Point = { x: number; y: number };

/**
 * A lens-only crop for the local standing view. Preserve shots and the rail
 * overview rather than enlarging ball meshes independently of their contacts.
 */
export function snookerPortraitZoom(
  camera: PerspectiveCamera,
  table: Object3D,
  balls: readonly Ball[],
  cue: Ball,
  pockets: readonly (Point | { center: Point })[],
  ballCenterY: number,
  radius: number,
  standingBlend: number
) {
  const portrait = 1 - eased(camera.aspect, 0.59, 0.85);
  const requested = 1 + (PORTRAIT_PLAY_ZOOM - 1) * portrait * eased(standingBlend, 0.62, 1);
  if (requested <= 1 || !cue.active || !Number.isFinite(radius) || radius <= 0) return 1;
  camera.updateMatrixWorld();
  table.updateWorldMatrix(true, false);
  viewFromTable.multiplyMatrices(camera.matrixWorldInverse, table.matrixWorld);
  const e = viewFromTable.elements;
  const scale = Math.max(
    Math.hypot(e[0], e[1], e[2]),
    Math.hypot(e[4], e[5], e[6]),
    Math.hypot(e[8], e[9], e[10])
  );
  const fov = Math.tan(MathUtils.degToRad(camera.fov) / 2);
  let zoom = requested;
  const fit = (position: Point, r: number, radiusY = ballCenterY) => {
    anchor.set(position.x, radiusY, position.y).applyMatrix4(viewFromTable);
    const depth = -anchor.z;
    const rad = r * scale;
    if (!(depth > rad + camera.near)) return;
    const centreX = Math.abs(anchor.x) / (depth * fov * camera.aspect);
    const centreY = Math.abs(anchor.y) / (depth * fov);
    // Conservative bound over the projected ball/pocket, including depth
    // variation. Never crop a marker that currently fits in the view.
    const extentX = (Math.abs(anchor.x) + rad) / ((depth - rad) * fov * camera.aspect);
    const extentY = (Math.abs(anchor.y) + rad) / ((depth - rad) * fov);
    const edge = Math.max(extentX, extentY);
    const offscreen = Math.max(centreX, centreY);
    const fitZoom = Math.max(1, 0.97 / Math.max(edge, 1e-5));
    if (position === cue.pos) zoom = Math.min(zoom, fitZoom);
    else {
      // Make entry/exit continuous as an already cropped marker leaves view.
      // Full markers are strictly protected; pre-existing cropped ones can
      // ease off the edge instead of hard resetting the user's lens.
      const fadeOutside = eased(offscreen, 1.04, 1.18);
      zoom = Math.min(zoom, MathUtils.lerp(fitZoom, requested, fadeOutside));
    }
  };
  fit(cue.pos, radius);
  for (const ball of balls) if (ball !== cue && ball.active && ball.mesh?.visible !== false) fit(ball.pos, radius);
  for (const pocket of pockets) fit('center' in pocket ? pocket.center : pocket, radius * 1.4);
  return zoom;
}
