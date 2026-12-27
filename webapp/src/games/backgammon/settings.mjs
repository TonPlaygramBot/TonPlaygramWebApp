import { DICE, FINISHES } from './layout.mjs';
export const levels = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const key = 'tpg.backgammon.v1';
export function preferences() {
  let p;
  try {
    p = JSON.parse(localStorage.getItem(key));
  } catch {}
  return {
    finish: Object.hasOwn(FINISHES, p?.finish) ? p.finish : 'club',
    dice: Object.hasOwn(DICE, p?.dice) ? p.dice : 'ivory',
    difficulty: Object.hasOwn(levels, p?.difficulty) ? p.difficulty : 'normal',
    hints: p?.hints !== false,
    angle: [0, 1, 2].includes(p?.angle) ? p.angle : 0
  };
}
export function remember(value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
