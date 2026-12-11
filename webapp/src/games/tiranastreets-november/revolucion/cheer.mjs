import { neonActive } from './neon.mjs';

export const cheerBeats = [.25, .75, 1.25, 1.75];
export const cheerDuration = 2.1;
export const cheerBonus = 4;
export const cheerItem = { name: 'Baseball bat', color: '#ffbd55' };

export function startCheerPickup(stage) {
  return { x: stage % 2 ? -1.15 : 1.15, z: -2.35, taken: false, age: -1, usedAt: -1 };
}

export function cheerStatus({ cheer, index, art, neon }) {
  if (!cheer.taken) return 'missing';
  if (cheer.age >= 0) return 'playing';
  if (cheer.usedAt === index) return 'spent';
  return art || neonActive(neon) ? 'busy' : 'ready';
}

// A common phase keeps the crowd, Turi and the UI on the same beat.
export function cheerPulse(age) {
  if (age < 0 || age >= 2) return 0;
  return Math.sin(age * Math.PI * 2) ** 2;
}

// A cheer belongs to the objective where it started. Advancing mid-phrase
// leaves the next objective available after the current animation finishes.
export function stepCheer(march, request, dt) {
  const { cheer } = march;
  if (request && cheerStatus(march) === 'ready') {
    cheer.usedAt = march.index;
    cheer.age = 0;
    march.gearNotice = 'Tirana! Tirana!';
    march.gearNoticeTime = cheerBeats[3];
  }
  if (cheer.age < 0) return;
  const previous = cheer.age;
  cheer.age += dt;
  for (const beat of cheerBeats) {
    if (previous >= beat || cheer.age < beat) continue;
    if (beat === cheerBeats.at(-1)) {
      march.events.push('encore');
      march.seconds += cheerBonus;
      march.pulse = 1;
      march.gearNotice = 'Crowd cheer  ·  +' + cheerBonus + 's';
      march.gearNoticeTime = 1.8;
    } else {
      march.events.push('cheer');
    }
  }
  if (cheer.age >= cheerDuration) cheer.age = -1;
}
