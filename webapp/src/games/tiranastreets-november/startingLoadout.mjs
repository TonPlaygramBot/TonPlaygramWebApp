import {reserveCapacity} from './shared/ammunition.mjs';
import {WEAPON_BY_ID, STARTER_WEAPON} from './shared/weapons.mjs';
import {UPLOADED_WEAPONS} from './shared/uploadedWeapons.mjs';

// Existing portable Ludo variants whose Streets definitions, locally shipped
// thumbnails and model mappings have already been authored. This is only a
// solo starting-kit choice; paid/store ownership is not granted.
export const LUDO_STARTING_VARIANTS = Object.freeze([
  'polyPistol01Attack', 'polyRevolver01Attack', 'polyRevolver02Attack',
  'polySmg01Attack', 'polyAssaultRifle01Attack',
  'polyShotgun01Attack', 'polyShotgun02Attack', 'polyShotgun03Attack',
  'polySawedOff01Attack'
]);
// These legacy Ludo labels are already backed by equivalent Streets props
// and simulation entries. Keep equivalent choices in the same starter slot
// family so alternate names do not multiply slots/ammo at setup.
export const LUDO_STARTING_EQUIVALENTS = Object.freeze({
  assaultRifleAttack: 'ak47VolleyAttack',
  compactCarbineAttack: 'ak47VolleyAttack',
  smgBurstAttack: 'uziSprayAttack',
  sniperShotAttack: 'mosinMarksmanAttack',
  marksmanDmrAttack: 'mosinMarksmanAttack'
});
const startingFamily = id => Object.hasOwn(LUDO_STARTING_EQUIVALENTS,id)
  ? LUDO_STARTING_EQUIVALENTS[id] : id;
export const sharesStartingWeaponFamily = (a,b) => startingFamily(a)===startingFamily(b);
export const STARTING_WEAPON_CHOICES = Object.freeze([
  ...UPLOADED_WEAPONS.map(w=>w.id), 'ak47VolleyAttack', 'uziSprayAttack', 'mosinMarksmanAttack', ...LUDO_STARTING_VARIANTS,
  ...Object.keys(LUDO_STARTING_EQUIVALENTS)
]);
export const DEFAULT_LOADOUT = Object.freeze(['adaptiveCombatRifleAttack','vityazAttack','makarovAttack']);
const allowed = new Set(STARTING_WEAPON_CHOICES);
let selected = null;
export function validStartingLoadout(ids) {
  return Array.isArray(ids) && ids.length===3 && ids.every(id=>allowed.has(id)) && new Set(ids.map(startingFamily)).size===3;
}
export function selectStartingLoadout(ids) {
  if(!validStartingLoadout(ids)) throw Error('Choose exactly three weapons from different starting-kit families.');
  selected=Object.freeze([...ids]);
}
export function selectedStartingLoadout() { return selected; }
/** Local run equipment only. This never grants TPG account ownership or refills
 * existing ammunition. Purchased equipment and saved progress are preserved. */
export function applyStartingLoadout(player, ids=selected, fresh=false) {
  if(!validStartingLoadout(ids))return false;
  player.inventory ||= {};
  if(fresh && !ids.includes(STARTER_WEAPON))delete player.inventory[STARTER_WEAPON];
  for(const id of ids){
    const w=WEAPON_BY_ID.get(id);
    if(fresh||!player.inventory[id])player.inventory[id]={ammo:w.magazine,reserve:Math.min(reserveCapacity(w),w.magazine*(fresh?5:3))};
  }
  if(fresh||!Array.isArray(player.carriedSlots)){
    player.carriedSlots=[...ids];player.weapon=ids[0];player.holsteredWeapon=ids[0];
  }
  player.reloadAt=0;
  return true;
}
