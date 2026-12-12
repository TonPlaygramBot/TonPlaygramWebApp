/** @typedef {'laser' | 'sling'} NeonAction */
/** @typedef {NeonAction | 'star1' | 'star2' | 'star3' | 'neon'} NeonCue */

export const lightDuration = 4.2;
export const starsReady = .65;
export const popTimes = [.55, .82, 1.09];
export const noteColors = [0xb45bff, 0xffbd28, 0x11edff];
export const slingDuration = 1.9;
export const neonBonus = { resolve: 10, boost: 5 };

export function startNeon() {
  return { age: -1, slingAge: -1, linked: false, usedAt: -1, reward: false };
}

export function neonActive({ age, slingAge }) {
  return age >= 0 || slingAge >= 0;
}

export function canPlayNeon({ neon, cheer, art }, request) {
  if (art || cheer.age >= 0 || neon.slingAge >= 0) return false;
  if (request === 'laser') return neon.age < 0;
  return request === 'sling' && (neon.age < 0 || neon.age >= starsReady);
}

// Both the music and the stars follow the mission clock, including pauses.
export function stepNeon(march, request, dt) {
  const n = march.neon;
  if (request && canPlayNeon(march, request)) {
    march.events.push(request);
    if (request === 'laser') {
      n.age = 0;
    } else {
      n.slingAge = 0;
      n.linked = n.age >= 0;
      // Remember the current objective even if Turi moves on before the finale.
      n.reward = n.linked && n.usedAt !== march.index;
      if (n.reward) n.usedAt = march.index;
    }
  }
  if (n.age >= 0) n.age += dt;
  if (n.slingAge < 0) {
    if (n.age >= lightDuration) n.age = -1;
    return;
  }

  const old = n.slingAge;
  n.slingAge += march.view?.held === 'sling' ? Math.min(dt, Math.max(0, .22 - old)) : dt;
  for (const [i, at] of popTimes.entries()) {
    if (old >= at || n.slingAge < at) continue;
    if (i < popTimes.length - 1 || !n.reward) {
      march.events.push('star' + (i + 1));
      continue;
    }
    march.events.push('neon');
    const gain = Math.min(100 - march.resolve, neonBonus.resolve);
    march.resolve += gain;
    march.boost += neonBonus.boost;
    march.pulse = 1;
    march.gearNotice = 'Neon combo  ·  Sprint +' + neonBonus.boost + 's' + (gain ? '  ·  Resolve +' + gain : '');
    march.gearNoticeTime = 2;
  }
  if (n.slingAge >= slingDuration) {
    n.age = n.slingAge = -1;
    n.linked = n.reward = false;
  }
}
