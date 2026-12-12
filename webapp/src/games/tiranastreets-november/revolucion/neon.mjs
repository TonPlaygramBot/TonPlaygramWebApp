/** @typedef {'laser' | 'paintball'} NeonAction */
/** @typedef {'laser' | 'paint' | 'neon'} NeonCue */

export const lightDuration = 4.2;
export const paintReady = .65;
// Timing for the separate collectible's presentation pose.
export const burstTime = .38;
export const slingDuration = 1.34;
export const neonBonus = { resolve: 10, boost: 5 };

export function startNeon() {
  return { age: -1, linkedAt: -1, usedAt: -1 };
}

export function neonActive({ age }) {
  return age >= 0;
}

export function canPlayNeon({ neon, cheer, art }, request) {
  if (art || cheer.age >= 0) return false;
  if (request === 'laser') return neon.age < 0;
  return request === 'paintball' && (neon.age < 0 || neon.age >= paintReady);
}

export function stepNeon(march, request, dt) {
  const n = march.neon;
  if (request === 'laser' && canPlayNeon(march, request)) {
    n.age = 0;
    march.events.push('laser');
  }
  if (n.age < 0) return;
  n.age += dt;
  if (n.age >= lightDuration) n.age = -1;
}

// All shortcuts go through the same kit switch. Switching from a lit show
// to Ink reserves the current objective until release. Stowing cancels it.
export function linkPaint(march, kind) {
  const n = march.neon;
  if (kind !== 'ink') n.linkedAt = -1;
  else if (n.age >= paintReady) {
    const objective = march.session?.rounds ?? march.index;
    n.age = -1;
    n.linkedAt = n.usedAt === objective ? -1 : objective;
  }
}

// The released bubble owns its link, even when another kit is selected
// while it is still in the street. Only an actual collision can pay it.
export function paintContact(march, objective) {
  const n = march.neon;
  if (objective == null || objective <= n.usedAt) {
    march.events.push('paint');
    return;
  }
  n.usedAt = objective;
  march.events.push('neon');
  const gain = Math.min(100 - march.resolve, neonBonus.resolve);
  march.resolve += gain;
  march.boost += neonBonus.boost;
  march.pulse = 1;
  march.gearNotice = 'Neon combo  ·  Sprint +' + neonBonus.boost + 's' + (gain ? '  ·  Resolve +' + gain : '');
  march.gearNoticeTime = 2;
}
