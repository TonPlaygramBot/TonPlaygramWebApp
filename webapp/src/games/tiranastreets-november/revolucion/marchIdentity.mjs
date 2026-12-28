import {hasBonus} from './gear.mjs';

// One stable clothing key for both close rigs and the distant pose atlas.
// Only the fourth everyday palette is open-faced. Hooded ranks, helpers
// and people who received a mask keep their actual headgear.
export const marchColour = id => Math.imul(id ^ (id >>> 3), 0x9e3779b9) >>> 29;
export const openPalette=4;
export function openFace(a) {
  return !!a?.plainClothes && a.frontRow==null && !a.helper && !a.supplies?.mask;
}
export function recognized(s,person) {
  if (!s.session?.config?.career) return false;
  return person===s.player
    ? s.contact.identifiedUntil>s.elapsed && !hasBonus(s.equipped,'mask')
    : person?.identifiedUntil>s.elapsed && openFace(person);
}
