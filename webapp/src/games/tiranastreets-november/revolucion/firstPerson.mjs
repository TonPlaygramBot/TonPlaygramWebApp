import { burstTimes } from './artActions.mjs';

/** @typedef {import('./artActions.mjs').ArtKind | 'sling'} Display */

export function startView() {
  return {
    enabled: true,
    held: /** @type {Display | undefined} */ (undefined),
    yaw: 0, pitch: 0,
    surface: /** @type {'metal'|'plastic'} */ ('metal'),
    blooms: burstTimes.map(() => ({ yaw: 0, pitch: 0 }))
  };
}

export function displayKind(s) {
  return s.art?.kind ?? (s.neon.slingAge >= 0 ? 'sling' : undefined);
}

export function look(view, dx, dy) {
  if (!view.enabled) return;
  view.yaw = Math.max(-1.35, Math.min(1.35, view.yaw + dx));
  view.pitch = Math.max(-.44, Math.min(.44, view.pitch + dy));
}

// Keep the sky choreography independent of the camera after each flower
// opens. Turning during the show only moves the upcoming lights.
export function updateView(s, previousAge) {
  const v = s.view;
  const kind = displayKind(s);
  if (!kind || !v.enabled) {
    v.yaw = v.pitch = 0;
    v.held = undefined;
  }
  if (previousAge < 0 && kind === 'stone') v.surface = v.surface === 'metal' ? 'plastic' : 'metal';
  if (kind === 'fireworks') {
    for (let i = 0; i < burstTimes.length; i++) {
      if (previousAge >= burstTimes[i]) continue;
      // Follow and orbit cameras can face either way on a live walk.
      v.blooms[i].yaw = s.session?.camera.yaw ?? v.yaw;
      v.blooms[i].pitch = v.pitch;
    }
  }
}
