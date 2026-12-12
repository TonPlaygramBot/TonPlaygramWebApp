/** @typedef {'laser' | 'sling'} NeonAction */
/** @typedef {'laser' | 'paint' | 'neon'} NeonCue */
/** @typedef {{u: number, v: number, id: number}} PaintSpot */

export const lightDuration = 4.2;
export const paintReady = .65;
export const previewTime = .22;
export const burstTime = .38;
export const slingDuration = 1.34;
export const paintColors = ['#fc1762', '#05d8ed', '#ffc41b', '#9540ff', '#84ef26'];
export const paintLimit = 24;
export const neonBonus = { resolve: 10, boost: 5 };

export function startNeon() {
  return {
    age: -1, slingAge: -1, linked: false, usedAt: -1, reward: false,
    originYaw: 0, originPitch: 0, total: 0, placing: false, spot: { u: .5, v: .5, id: 0 }, marks: /** @type {PaintSpot[]} */ ([])
  };
}

export function neonActive({ age, slingAge }) {
  return age >= 0 || slingAge >= 0;
}

export function canPlayNeon({ neon, cheer, art }, request) {
  if (art || cheer.age >= 0) return false;
  if (neon.slingAge >= 0) return request === 'sling' && neon.slingAge >= burstTime + .24;
  if (request === 'laser') return neon.age < 0;
  return request === 'sling' && (neon.age < 0 || neon.age >= paintReady);
}

// Coordinates belong only to the mural. Follow and orbit views distribute
// colours across the poster automatically on successive taps.
function positionSpot({ view, session, neon }, spot) {
  if (!view.enabled) {
    spot.u = .5 + .28 * Math.sin(spot.id * 2.4);
    spot.v = .5 + .17 * Math.sin(spot.id * 1.8);
  } else {
    // Anchor the first tap to the current camera, including when the
    // player is facing back down the street across the ±π seam.
    const yaw = session ? session.camera.yaw - neon.originYaw : view.yaw;
    const pitch = session ? session.camera.pitch - neon.originPitch : view.pitch;
    const pan = session ? Math.atan2(Math.sin(yaw), Math.cos(yaw)) : yaw;
    spot.u = Math.max(.09, Math.min(.91, .5 + pan * .7));
    spot.v = Math.max(.16, Math.min(.84, .5 - pitch));
  }
}

export function stepNeon(march, request, dt) {
  const n = march.neon;
  if (request && canPlayNeon(march, request)) {
    if (request === 'laser') {
      n.age = 0;
      march.events.push('laser');
    } else {
      // Reuse the open mural on a new tap. One light show can pay only once.
      if (n.slingAge >= 0) n.age = -1;
      else if (march.session) {
        n.originYaw = march.session.camera.yaw;
        n.originPitch = march.session.camera.pitch;
      }
      n.slingAge = n.slingAge >= 0 ? previewTime : 0;
      n.spot = { id: n.total, u: .5, v: .5 };
      n.placing = true;
      n.linked = n.age >= 0;
      const objective = march.session?.rounds ?? march.index;
      n.reward = n.linked && n.usedAt !== objective;
      if (n.reward) n.usedAt = objective;
    }
  }
  if (n.age >= 0) n.age += dt;
  if (n.slingAge < 0) {
    if (n.age >= lightDuration) n.age = -1;
    return;
  }

  const old = n.slingAge;
  const held = march.view.held === 'sling';
  // Freeze the print when the preview ends, even if the camera keeps moving.
  if (n.placing) {
    positionSpot(march, n.spot);
    n.placing = held;
  }
  n.slingAge = held ? Math.min(previewTime, old + dt) : old + dt;
  if (old < burstTime && n.slingAge >= burstTime) {
    n.marks.push(n.spot);
    if (n.marks.length > paintLimit) n.marks.shift();
    n.total++;
    march.events.push(n.reward ? 'neon' : 'paint');
    if (n.reward) {
      const gain = Math.min(100 - march.resolve, neonBonus.resolve);
      march.resolve += gain;
      march.boost += neonBonus.boost;
      march.pulse = 1;
      march.gearNotice = 'Neon combo  ·  Sprint +' + neonBonus.boost + 's' + (gain ? '  ·  Resolve +' + gain : '');
      march.gearNoticeTime = 2;
    }
  }
  if (n.slingAge >= slingDuration) {
    n.age = n.slingAge = -1;
    n.linked = n.reward = false;
  }
}
