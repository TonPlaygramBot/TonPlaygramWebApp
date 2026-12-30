import {ROYALE_DEFAULT_LOADOUT, ROYALE_LOADOUT_CHOICES} from '../battle-royale/royaleStarter.mjs';
import {reserveCapacity} from '../shared/ammunition.mjs';
import {assignCarriedSlot, CARRY_SLOT_COUNT} from '../shared/carriedLoadout.mjs';
import {STARTER_WEAPON, STARTER_WEAPONS, WEAPON_BY_ID} from '../shared/weapons.mjs';

const choices = new Set(ROYALE_LOADOUT_CHOICES.map(item=>item.id));

// Only the local Career player receives these starter items. Never run the
// match reset, refill an existing stack or change the account's unlocks.
function starterStack(id) {
  const w=WEAPON_BY_ID.get(id);
  return {ammo:w.magazine,reserve:Math.min(reserveCapacity(w),w.magazine*5)};
}

export function startCareerLoadout(player,profile) {
  if (profile.active || profile.explore || profile.completed.length ||
      player.weapon!==STARTER_WEAPON || Object.keys(player.inventory).some(id=>!STARTER_WEAPONS.includes(id))) return;
  for (const id of ROYALE_DEFAULT_LOADOUT) player.inventory[id] ??= starterStack(id);
  player.carriedSlots=[...ROYALE_DEFAULT_LOADOUT];
  player.holsteredWeapon=player.carriedSlots[0];
  player.weapon='';
}

/** @param {import('../shared/engine.mjs').Player['inventory']} inventory */
export function careerGear(inventory) {
  const items={...inventory};
  for (const id of choices) items[id] ??= starterStack(id);
  return items;
}

export function assignCareerSlot(player,index,id) {
  if (!Array.isArray(player.carriedSlots) || !Number.isInteger(index) || index<0 || index>=CARRY_SLOT_COUNT) return false;
  if (choices.has(id)) player.inventory[id] ??= starterStack(id);
  return assignCarriedSlot(player,index,id,WEAPON_BY_ID);
}
