// The props are cosmetic. Only campaign time advances their choreography.
/** @typedef {'egg' | 'tomato' | 'stone' | 'flame' | 'fireworks'} ArtKind */
/** @typedef {{ kind: ArtKind, age: number }} ArtAction */
/** @typedef {Exclude<ArtKind, 'fireworks'> | 'firework' | 'toss'} ArtCue */

/** @type {readonly ArtKind[]} */
export const artKinds = ['egg', 'tomato', 'stone', 'flame', 'fireworks'];
export const printImage = {
  stone: '/assets/tirana-streets/revolucion/stone-art.png',
  flame: '/assets/tirana-streets/revolucion/glass-art.png'
};
export const releaseTime = .42;
export const paintTime = 1.06;
export const burstTimes = [.65, 1.15, 1.65, 2.15, 2.65];
const exhibitDuration = 3.6;

/** @param {ArtKind} kind */
export function isPrint(kind) {
  return kind === 'stone' || kind === 'flame';
}

// The sculpture stays at the print's location throughout its reveal.
/** @param {number} age */
export function sculptureScale(age) {
  const t = Math.max(0, Math.min(1, (age - paintTime) / (1.55 - paintTime),
    (exhibitDuration - age) / (exhibitDuration - 3)));
  return t * t * (3 - 2 * t);
}

/** @param {ArtKind} kind */
export function artDuration(kind) {
  if (isPrint(kind)) return exhibitDuration;
  return kind === 'fireworks' ? 4.1 : 1.95;
}

/**
 * A request is an edge, never a held button. Keep the same action object until
 * the animation finishes so the renderer can remember its release position.
 * @param {ArtAction | null} current
 * @param {ArtKind | undefined} request
 * @param {number} dt
 * @param {ArtCue[]} cues
 * @returns {ArtAction | null}
 */
export function stepArt(current, request, dt, cues) {
  if (!current) {
    if (!request || !artKinds.includes(request)) return null;
    current = { kind: request, age: 0 };
  }
  const { kind, age } = current;
  current.age += dt;
  if (kind === 'fireworks') {
    for (const time of burstTimes) if (age < time && current.age >= time) cues.push('firework');
  } else {
    if (age < releaseTime && current.age >= releaseTime) cues.push('toss');
    if (age < paintTime && current.age >= paintTime) cues.push(kind);
  }
  return current.age >= artDuration(kind) ? null : current;
}
