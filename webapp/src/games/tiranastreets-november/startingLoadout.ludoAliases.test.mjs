import assert from 'node:assert/strict';
import test from 'node:test';
import {WEAPON_BY_ID} from './shared/weapons.mjs';
import {LUDO_STARTING_EQUIVALENTS,STARTING_WEAPON_CHOICES,DEFAULT_LOADOUT,
  applyStartingLoadout,sharesStartingWeaponFamily,validStartingLoadout} from './startingLoadout.mjs';

test('all five alternate Ludo starter choices use the same existing arcade behavior as their families',()=>{
 assert.equal(Object.keys(LUDO_STARTING_EQUIVALENTS).length,5);
 for(const [variantId,canonicalId] of Object.entries(LUDO_STARTING_EQUIVALENTS)){
  const fields=w=>Object.fromEntries(Object.entries(w).filter(([key])=>!['id','label','model','price'].includes(key)));
  assert.deepEqual(fields(WEAPON_BY_ID.get(variantId)),fields(WEAPON_BY_ID.get(canonicalId)));
  assert.ok(STARTING_WEAPON_CHOICES.includes(variantId));
  assert.ok(STARTING_WEAPON_CHOICES.includes(canonicalId));
  assert.ok(sharesStartingWeaponFamily(variantId,canonicalId));
  assert.ok(!sharesStartingWeaponFamily(variantId,DEFAULT_LOADOUT[1]));
 }
});
test('player can choose the alternate name without taking two slots in the same family',()=>{
 const a='assaultRifleAttack', a2='compactCarbineAttack',shared='ak47VolleyAttack';
 assert.ok(!validStartingLoadout([a,a2,DEFAULT_LOADOUT[1]]));
 assert.ok(!validStartingLoadout([a,shared,DEFAULT_LOADOUT[1]]));
 const kit=[a,...DEFAULT_LOADOUT.slice(1)];
 assert.ok(validStartingLoadout(kit));
 const player={weapon:'',inventory:{[a]:{ammo:0,reserve:0}},cash:81};
 assert.ok(applyStartingLoadout(player,kit));
 assert.equal(player.weapon,a);
 assert.deepEqual(player.inventory[a],{ammo:0,reserve:0});
 assert.equal(player.cash,81);
 assert.ok(!Object.hasOwn(player.inventory,shared));
});
test('shop-held definitions and nonportable capture events are not granted by the starting selector',()=>{
 for(const id of ['glockSidearmAttack','krsvBurstAttack','smithSidearmAttack','sigsauerTacticalAttack','shotgunBlastAttack',
  'fpsGunAttack','polyRobotFlyingGunAttack','polyRobotLargeGunAttack','droneAttack','polyTank01Attack','missileJavelin']){
  assert.ok(!STARTING_WEAPON_CHOICES.includes(id),id);
 }
});
