// The game may advance the turn as soon as a choice is committed. Keep the
// acting seat through physical release, then read the latest live turn.
export function createTurnSeatFocus(motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')) {
  let held, until = 0, startedAt = 0, previous = 0, manual = false;
  const frame = { seat: undefined, changed: false, weight: 0 };
  return {
    hold(index, releaseAt) {
      if (!Number.isInteger(index) || index < 0 || !Number.isFinite(releaseAt)) return;
      held = index;
      until = releaseAt;
    },
    manual() { manual = true; },
    reset() {
      frame.seat = undefined;
      manual = false;
      until = 0;
    },
    step(active, now) {
      if (motion?.matches) until = 0;
      const seat = now < until ? held : active ?? null;
      frame.changed = frame.seat !== seat;
      if (frame.changed) {
        frame.seat = seat;
        startedAt = now;
        previous = 0;
        manual = false;
      }
      if (manual) return null;
      // Fraction of the remaining angle. No independent RAF, no camera
      // timers, and the same easing curve at 30, 60 or 120 Hz.
      const t = motion?.matches ? 1 : Math.min(1, Math.max(0, (now - startedAt) / 440));
      // Turning reduced motion off during a snap must never rewind it.
      const progress = Math.max(previous, t * t * (3 - 2 * t));
      frame.weight = progress >= 1 ? 1 : (progress - previous) / (1 - previous);
      previous = progress;
      return frame;
    }
  };
}

// Keep the board above the controls during the landscape winner pan. Only
// widen the lens: the horizontal and vertical focus stay on the award.
function fitAwardZoom(zoom, camera, basis, yaw, pitch, award, x, y, z) {
  const p = camera.projectionMatrix.elements;
  const baseYaw = Math.atan2(basis.baseForward.x, basis.baseForward.z);
  const viewYaw = baseYaw + yaw;
  const elevation = Math.asin(basis.baseForward.y) + pitch;
  const fX = Math.sin(viewYaw), fZ = Math.cos(viewYaw);
  const c = Math.cos(elevation), s = Math.sin(elevation);
  const { position } = basis;
  const left = -.91 + p[8], right = .91 + p[8];
  const bottom = award.bottom + p[9], top = .89 + p[9];
  const include = (px, py, pz) => {
    const planar = px * fX + pz * fZ;
    const depth = planar * c + py * s;
    if (depth <= .03) return;
    const dx = (-px * fZ + pz * fX) * p[0] / (depth * camera.zoom);
    const dy = (py * c - planar * s) * p[5] / (depth * camera.zoom);
    if (dx > 0 && right > 0) zoom = Math.min(zoom, right / dx);
    if (dx < 0 && left < 0) zoom = Math.min(zoom, left / dx);
    if (dy > 0 && top > 0) zoom = Math.min(zoom, top / dy);
    if (dy < 0 && bottom < 0) zoom = Math.min(zoom, bottom / dy);
  };
  for (const point of award.board) include(point.x - position.x, point.y - position.y, point.z - position.z);
  if (award.point) include(award.point.x - position.x, award.point.y - position.y, award.point.z - position.z);
  include(x, y, z);
  return zoom;
}

// The poker camera looks from the seated player's eyes. Aim between
// the hands and face in the visible part of the asymmetric frustum.
export function facePokerSeat(angles, basis, camera, seat, weight, award) {
  let yaw = 0, pitch = 0;
  let zoom = basis.baseZoom ?? camera.zoom;
  const projection = camera.projectionMatrix.elements;
  if (seat && (!seat.isHuman || award)) {
    const { position, baseForward } = basis;
    const end = award?.self ? seat.chipAnchor : seat.seatPos;
    const offset = award?.self ? 0 : -.6;
    const point = award?.point;
    const mix = point ? (award.self ? .65 : .50) : 0;
    const targetX = end.x + seat.forward.x * offset;
    const targetZ = end.z + seat.forward.z * offset;
    const targetY = award?.self ? end.y : seat.cardAnchor.y + .61;
    const x = targetX + mix * ((point?.x ?? targetX) - targetX) - position.x;
    const z = targetZ + mix * ((point?.z ?? targetZ) - targetZ) - position.z;
    const y = targetY + mix * ((point?.y ?? targetY) - targetY) - position.y;
    // From the adjacent chair the player's face and card grip can span
    // more than a phone's whole horizontal field of view. Open the lens
    // just enough for both, retaining the local eye and HUD offset.
    const handX = (point ?? seat.cardAnchor).x - position.x;
    const handZ = (point ?? seat.cardAnchor).z - position.z;
    const tangent = Math.abs((handX*z - handZ*x) / (handX*x + handZ*z));
    const scale = projection[0] / camera.zoom;
    zoom = Math.min(zoom, .82 / (scale * Math.max(.01, tangent)));
    let ratio = zoom / camera.zoom;
    yaw = Math.atan2(baseForward.z * x - baseForward.x * z, baseForward.x * x + baseForward.z * z)
      + Math.atan(projection[8] / (ratio * projection[0]));
    pitch = Math.atan2(y, Math.hypot(x, z)) - Math.asin(baseForward.y)
      - Math.atan((.24 + projection[9]) / (ratio * projection[5]));
    pitch = Math.max(-.38, Math.min(.59, pitch));
    if (award?.board?.length) {
      for (let i = 0; i < 2; i++) {
        zoom = fitAwardZoom(zoom, camera, basis, yaw, pitch, award,
          targetX - position.x, targetY - position.y, targetZ - position.z);
        ratio = zoom / camera.zoom;
        yaw = Math.atan2(baseForward.z * x - baseForward.x * z, baseForward.x * x + baseForward.z * z)
          + Math.atan(projection[8] / (ratio * projection[0]));
        pitch = Math.atan2(y, Math.hypot(x, z)) - Math.asin(baseForward.y)
          - Math.atan((.24 + projection[9]) / (ratio * projection[5]));
        pitch = Math.max(-.38, Math.min(.59, pitch));
      }
    }
  }
  if (Math.abs(zoom - camera.zoom) > 1e-6) {
    camera.zoom += (zoom - camera.zoom) * weight;
    camera.updateProjectionMatrix();
  }
  angles.yaw += (yaw - angles.yaw) * weight;
  angles.pitch += (pitch - angles.pitch) * weight;
}
