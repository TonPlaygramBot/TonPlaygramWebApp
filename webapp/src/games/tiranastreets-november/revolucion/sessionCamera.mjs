// Yaw is measured clockwise from the march direction (local -Z). The rest
// of the city transform is applied after the eye and focus are positioned.
const views = /** @type {const} */ (['follow', 'first', 'orbit', 'overview', 'spectator']);
const pitchRange = {
  // initial, minimum, maximum, in radians above the horizon
  follow: [-.45, -1.17, -.14],
  first: [-.1, -1.25, 1.1],
  orbit: [-.24, -1.32, -.045],
  overview: [-1.36, -1.53, -.93],
  spectator: [-.62, -1.44, -.19]
};
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

export function startCamera() {
  return {
    kind: /** @type {typeof views[number]} */ ('follow'),
    yaw: 0, pitch: pitchRange.follow[0], zoom: 1,
    x: 0, z: 0, detached: false, arcade:false, focusLoad:0
  };
}

/** @typedef {ReturnType<typeof startCamera>} SessionCamera */

// Preserve direction, camera mode and the spectator's position.
/** @param {SessionCamera} view */
export function resetCameraFraming(view) {
  const level = view.arcade && !['overview', 'spectator'].includes(view.kind);
  view.pitch = level ? -.045 : pitchRange[view.kind][0];
  view.zoom = 1;
}

/** @param {SessionCamera} view */
export function nextCamera(view) {
  view.kind = views[(views.indexOf(view.kind) + 1) % views.length];
  view.pitch = pitchRange[view.kind][0];
  view.zoom = 1;
  view.detached = false;
  view.x = view.z = 0;
  return view.kind;
}

/** @param {SessionCamera} view */
export function turnCamera(view, right, up) {
  const [, low, high] = view.arcade && view.kind !== 'overview' && view.kind !== 'spectator'
    ? [0,-.94,.72] : pitchRange[view.kind];
  // The reticle stays on the actual view axis. A short loss of focus
  // makes small camera corrections heavier without moving a still view.
  const control = view.arcade && view.kind !== 'overview' && view.kind !== 'spectator'
    ? 1 - .46 * (view.focusLoad || 0) : 1;
  const yaw = view.yaw + right * control;
  view.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  view.pitch = clamp(view.pitch + up * control, low, high);
}

/** @param {SessionCamera} view */
export function zoomCamera(view, scale) {
  if (scale > 0 && Number.isFinite(scale)) view.zoom = clamp(view.zoom * scale, .65, 2.25);
}

// MovementStick and WASD both use positive Y for screen forward. Only the
// existing walk() step negates the result to convert it to the street's Z.
export function cameraInput(view, x, y) {
  const sin = Math.sin(view.yaw), cos = Math.cos(view.yaw);
  return { x: x * cos + y * sin, y: y * cos - x * sin };
}

/** @param {SessionCamera} view */
export function stepCamera(view, player, input, dt) {
  if (dt > 0) {
    if (input.lookX || input.lookY) turnCamera(view, (input.lookX || 0) * dt * 2, (input.lookY || 0) * dt);
    if (input.zoom) zoomCamera(view, Math.exp(input.zoom * dt));
  }
  const move = cameraInput(view, input.x, input.y);
  if (view.kind !== 'spectator') return move;
  if (dt > 0) {
    if (!view.detached) {
      view.x = player.x;
      view.z = player.z;
      view.detached = true;
    }
    const distance = dt * (input.sprint ? 15 : 8) / Math.max(1, Math.hypot(move.x, move.y));
    view.x = clamp(view.x + move.x * distance, -8.7, 8.7);
    view.z = clamp(view.z - move.y * distance, -72, 3);
  }
  return { x: 0, y: 0 };
}

// Raise the boom as it passes a parked vehicle. A lateral nudge would
// rotate screen right relative to the movement stick.
function clearance(trucks, player, sin, cos, reach) {
  let raise = 0;
  const along = 2 * Math.abs(sin) + 4 * Math.abs(cos);
  const across = 2 * Math.abs(cos) + 4 * Math.abs(sin);
  for (const truck of trucks) {
    if (truck.visible === false || truck.offStreet || truck.state === 'refill') continue;
    const dx = truck.x - player.x, dz = truck.z - player.z;
    const depth = -dx * sin + dz * cos;
    const side = Math.abs(dx * cos + dz * sin);
    const overlap = Math.min(reach - depth + along, depth + along, across - side);
    raise = Math.max(raise, clamp((overlap + .95) / 1.6, 0, 1));
  }
  // Ease into and out of the lift by spatial overlap. This stays reversible
  // on a fast turn, with no trailing camera motion on release or pause.
  return raise * raise * (3 - 2 * raise);
}

/**
 * Set the same local camera and focus that scene.ts transforms into Tirana.
 * @param {SessionCamera} view
 * @param {Array<{x:number,z:number,state?:string,offStreet?:boolean,visible?:boolean}>} trucks
 */
export function positionCamera(view, camera, focus, player, trucks = []) {
  const { yaw, pitch, kind, zoom } = view;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const tall = camera.aspect < .9;
  if (kind === 'first') {
    // Pinch scales focal length so the same gesture works at every FOV.
    const base = (tall ? 88 : 74) * Math.PI / 360;
    camera.fov = Math.atan(Math.tan(base) / zoom) * 360 / Math.PI;
    camera.position.set(player.x, 1.605, player.z);
    focus.set(player.x + sin, 1.605 + Math.tan(pitch), player.z - cos);
    return;
  }

  const center = kind === 'spectator' && view.detached ? view : player;
  camera.fov = tall ? 66 : 57;
  const radius = (kind === 'overview' ? (tall ? 32 : 23) :
    kind === 'spectator' ? 14 : kind === 'orbit' ? 5 : tall ? 9.5 : 8) / zoom;
  const lead = kind === 'follow' ? radius * .25 : 0;
  const height = kind === 'overview' ? .15 : 1.05;
  const reach = radius * Math.cos(pitch) - lead;
  const lift = clearance(trucks, center, sin, cos, reach);
  const eye = height - radius * Math.sin(pitch);
  camera.position.set(center.x - sin * reach, eye + Math.max(0, 6.5 - eye) * lift, center.z + cos * reach);
  focus.set(center.x + sin * lead, height, center.z - cos * lead);
}
