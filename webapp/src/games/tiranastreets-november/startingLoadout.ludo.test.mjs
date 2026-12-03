import assert from 'node:assert/strict';
import test from 'node:test';
import {WEAPON_BY_ID,STARTER_WEAPON} from './shared/weapons.mjs';
import {WEAPON_CALIBRATIONS} from './shared/weaponCalibration.mjs';
import {
 DEFAULT_LOADOUT,LUDO_STARTING_VARIANTS,STARTING_WEAPON_CHOICES,validStartingLoadout,applyStartingLoadout
} from './startingLoadout.mjs';

test('nine existing portable Ludo variants resolve while the three-item rule remains',()=>{
 assert.equal(LUDO_STARTING_VARIANTS.length,9);
 assert.equal(new Set(STARTING_WEAPON_CHOICES).size,STARTING_WEAPON_CHOICES.length);
 for(const id of LUDO_STARTING_VARIANTS) {
  const w=WEAPON_BY_ID.get(id);
  assert.ok(w?.model);
  assert.ok(['sidearm','smg','rifle','shotgun'].includes(w.category));
  assert.ok(validStartingLoadout([DEFAULT_LOADOUT[0],DEFAULT_LOADOUT[1],id]));
 }
 assert.ok(!validStartingLoadout([...DEFAULT_LOADOUT,LUDO_STARTING_VARIANTS[0]]));
 assert.ok(!validStartingLoadout(['shahedDrone',...DEFAULT_LOADOUT.slice(1)]));
 assert.ok(!validStartingLoadout(['polyBazooka01Attack',...DEFAULT_LOADOUT.slice(1)]));
 assert.ok(!validStartingLoadout(['sigsauerTacticalAttack',...DEFAULT_LOADOUT.slice(1)]));
});
test('new picks populate the local game inventory; an existing saved empty magazine is not refilled',()=>{
 const [a,b,c]=LUDO_STARTING_VARIANTS,p={
  weapon:STARTER_WEAPON,reloadAt:100,cash:321,inventory:{[a]:{ammo:0,reserve:0},punch:{ammo:1,reserve:0}}
 };
 assert.equal(applyStartingLoadout(p,[a,b,c]),true);
 assert.equal(p.weapon,a);
 assert.equal(p.reloadAt,0);
 assert.equal(p.cash,321);
 assert.deepEqual(p.inventory[a],{ammo:0,reserve:0});
 assert.equal(p.inventory[b].ammo,WEAPON_BY_ID.get(b).magazine);
 assert.equal(p.inventory.punch.ammo,1);
});

test('each existing local prop used by the Ludo variants has an explicit presentation basis',()=>{
 for(const file of ['q-pistol','q-shotgun','q-rifle','q-smg','smith']) {
  const basis=WEAPON_CALIBRATIONS[file+'.glb'];
  assert.equal(basis.forward.length,3);
  assert.equal(basis.up.length,3);
  assert.ok(Math.abs(basis.forward.reduce((sum,v,i)=>sum+v*basis.up[i],0))<.1);
 }
});
