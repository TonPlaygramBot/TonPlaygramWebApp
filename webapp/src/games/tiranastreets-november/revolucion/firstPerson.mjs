import { burstTimes } from './artActions.mjs';
import { keepInLane } from './streetLayout.mjs';

/** @typedef {import('./artActions.mjs').ArtKind} Display */

export function startView() {
  return {
    enabled: true,
    panorama: false,
    held: /** @type {Display | undefined} */ (undefined),
    yaw: 0, pitch: 0,
    surface: /** @type {'metal'|'plastic'} */ ('metal'),
    blooms: burstTimes.map(() => ({ yaw: 0, pitch: 0 }))
  };
}

export function displayKind(s) {
  return s.art?.kind;
}

export function look(view, dx, dy) {
  if (!view.enabled) return;
  const yaw = view.yaw + dx;
  if (view.panorama) {
    view.yaw = Math.abs(yaw) <= Math.PI ? yaw : Math.atan2(Math.sin(yaw), Math.cos(yaw));
  } else view.yaw = Math.max(-1.35, Math.min(1.35, yaw));
  view.pitch = Math.max(-.44, Math.min(.44, view.pitch + dy));
}

// Keep the sky choreography independent of the camera after each flower
// opens. Turning during the show only moves the upcoming lights.
export function updateView(s, previousAge) {
  const v = s.view;
  const kind = displayKind(s);
  v.panorama = !s.session && kind === 'fireworks';
  if (!kind || !v.enabled) {
    v.yaw = v.pitch = 0;
    v.held = undefined;
  }
  if (previousAge < 0 && kind === 'stone') v.surface = v.surface === 'metal' ? 'plastic' : 'metal';
  if (kind === 'fireworks') {
    // Live follow/orbit views have their own pitch even though the Story
    // first-person lens is off. Snapshot that view, never steer the camera.
    const camera = s.session?.camera;
    for (let i = 0; i < burstTimes.length; i++) {
      if (previousAge >= burstTimes[i]) continue;
      v.blooms[i].yaw = camera?.yaw ?? v.yaw;
      v.blooms[i].pitch = camera?.pitch ?? v.pitch;
    }
  }
}

// From behind, the centre line can run directly through Turi's silhouette
// after stowing a tag item. Use the open side of the paving without turning
// the camera. First-person prints still follow the centre of the view.
export function livePrintTile(tile, player, yaw, first, trucks) {
  const x = Math.sin(yaw), z = Math.cos(yaw);
  const span = first ? 2.7 : 3.8;
  const cx = player.x + x * span, cz = player.z - z * span;
  const side = first ? 0 : (Math.abs(cx) > 4.5 && cx * z > 0 || cz > 1.6 && x > 0 || cz < -70.6 && x < 0) ? -1.25 : 1.25;
  tile.x = cx + z * side;
  tile.z = Math.max(-72, Math.min(3, cz + x * side));
  keepInLane(tile, 0, trucks);
}
