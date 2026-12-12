// Only campaign time advances the street art choreography.
/** @typedef {'egg' | 'tomato' | 'stone' | 'flame' | 'fireworks' | 'flour'} ArtKind */
/** @typedef {{ kind: ArtKind, age: number }} ArtAction */
/** @typedef {Exclude<ArtKind, 'fireworks'> | 'firework' | 'toss'} ArtCue */

/** @type {readonly ArtKind[]} */
export const artKinds = ['egg', 'tomato', 'stone', 'flame', 'fireworks', 'flour'];
export const printImage = {
  stone: '/assets/tirana-streets/revolucion/stone-art.png',
  flame: '/assets/tirana-streets/revolucion/glass-art.png'
};
export const releaseTime = .42;
export const paintTime = 1.06;
// Opening, colour change, finale. The sign, haze, sound and skyline all
// advance on the same half-second beat regardless of the render rate.
export const festivalColors = [
  0xff0725, 0xd60037, 0xff943d,
  0x59ecff, 0x9566ff, 0xff4083,
  0xe40a22, 0xffaa36, 0xff001c
];
export const burstTimes = festivalColors.map((_, i) => .65 + .5*i);
const skyDuration = 6.1; // Hold the finale for 1.45 seconds.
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
  if (kind === 'flour') return 2.65;
  return kind === 'fireworks' ? skyDuration : 1.95;
}

// The sign and sky share one timeline, even when a frame skips over a beat.
export function festivalFrame(age, reduced = false) {
  const left = artDuration('fireworks') - age;
  if (age < 0 || left <= 0) return { lit: 0, glow: 0, lift: 0, reveal: 0 };
  const ease = n => {
    const t = Math.max(0, Math.min(1, n));
    return t * t * (3 - 2 * t);
  };
  const edge = Math.min(age, left);
  let lit = 0;
  while (lit < burstTimes.length && age >= burstTimes[lit]) lit++;
  return {
    lit,
    glow: reduced || !lit ? 0 : 1 - ease((age - burstTimes[lit - 1]) / .39),
    lift: ease((edge - .12) / .49),
    reveal: ease((edge - .09) / .19)
  };
}

/**
 * A request is an edge, never a held button. Keep the same action object until
 * the animation finishes so the renderer can remember its release position.
 * @param {ArtAction | null} current
 * @param {ArtKind | undefined} request
 * @param {number} dt
 * @param {ArtCue[]} cues
 * @param {ArtKind} [held]
 * @returns {ArtAction | null}
 */
export function stepArt(current, request, dt, cues, held) {
  if (!current) {
    if (!request || !artKinds.includes(request)) return null;
    current = { kind: request, age: 0 };
  }
  const { kind, age } = current;
  // Preview the art in hand while the user pans. Only the display clock
  // waits, so holding a key never pauses movement or a mission timer.
  const preview = kind === 'fireworks' ? .52 : .22;
  current.age += held === kind ? Math.min(dt, Math.max(0, preview - age)) : dt;
  if (kind === 'fireworks') {
    for (const time of burstTimes) if (age < time && current.age >= time) cues.push('firework');
  } else {
    if (age < releaseTime && current.age >= releaseTime) cues.push('toss');
    if (age < paintTime && current.age >= paintTime) cues.push(kind);
  }
  return current.age >= artDuration(kind) ? null : current;
}

// The legacy civic campaign keeps its own materials, separate from the live controls.
export const liveArtKinds = /** @type {const} */ (['stone','flame','fireworks']);
