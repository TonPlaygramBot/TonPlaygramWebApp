import test from 'node:test';
import assert from 'node:assert/strict';
import {ensureStarterWeapons,STARTER_WEAPON} from '../shared/weapons.mjs';
import {streetOpticalView} from './streetOpticalView.mjs';
import {latestArcadeReplay,arcadeReplayFrame,REPLAY_DURATION_MS} from './arcadeShotReplay.mjs';
test('the existing game item is granted once to fresh or legacy inventory without debit',()=>{
 const p={weapon:'egg',cash:32,inventory:{egg:{ammo:2,reserve:1}}};
 ensureStarterWeapons(p);
 assert.equal(p.cash,32);
 assert.equal(p.weapon,'egg');
 assert.ok(p.inventory[STARTER_WEAPON]);
 assert.deepEqual(p.inventory.egg,{ammo:2,reserve:1});
 assert.deepEqual(p.inventory.polyMolotov01Attack,{ammo:1,reserve:3});
 p.inventory.polyMolotov01Attack={ammo:0,reserve:0};
 ensureStarterWeapons(p);
 assert.deepEqual(p.inventory.polyMolotov01Attack,{ammo:0,reserve:0});
});
test('existing scoped virtual prop uses optics only in valid aim mode',()=>{
 const p={weapon:'sniperShotAttack',inventory:{}};
 assert.deepEqual(streetOpticalView(p,{aim:true,wall:1}),{mode:'scope',zoom:4,hideHeldProp:true});
 assert.equal(streetOpticalView(p,{aim:true,wall:.5}).zoom,1);
 assert.equal(streetOpticalView({...p,carId:'x'},{aim:true,wall:1}).zoom,1);
});
test('cinematic frame follows only the local recorded game trace and ends by itself',()=>{
 const clip={kind:'shot',owner:'me',weapon:'sniperShotAttack',at:2,x:0,y:1,z:0,toX:12,toY:1,toZ:0};
 const e=[clip,{...clip,owner:'npc'},{...clip,kind:'launch'}];
 const sample=latestArcadeReplay(e,'me',2.2);
 assert.deepEqual(arcadeReplayFrame(sample,0).target,{x:0,y:1,z:0});
 assert.ok(arcadeReplayFrame(sample,440).target.x>0);
 assert.ok(arcadeReplayFrame(sample,REPLAY_DURATION_MS-1).target.x>11.9);
 assert.equal(arcadeReplayFrame(sample,REPLAY_DURATION_MS),null);
 assert.equal(latestArcadeReplay([clip],'me',12.2),null);
});
