import assert from 'node:assert/strict';
import test from 'node:test';
import {scopeSandboxCareerStorage} from '../webapp/src/games/tiranastreets-november/street-career/sandboxCareerStorage.mjs';
const campaign='tirana-streets:street-career:v1';
const seed=JSON.stringify({completed:['start'],loadout:{inventory:{localItem:{ammo:5}}}});
const storage=()=>{const map=new Map([[campaign,seed]]);return {
 getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),map
};};
const game=(store)=>JSON.parse(store.getItem(campaign));
test('logout expiry, cross-account switch and account reopen keep their saved picks distinct',()=>{
 const raw=storage(),a=scopeSandboxCareerStorage(raw,'verified_a');
 assert.deepEqual(game(a),JSON.parse(seed));
 const progress=game(a);
 progress.completed.push('chapter_two');
 progress.loadout.inventory.storeGear={ammo:1};
 progress.loadout.inventory.localPickup={ammo:4};
 a.setItem(campaign,JSON.stringify(progress));
 const guest=scopeSandboxCareerStorage(raw);
 const b=scopeSandboxCareerStorage(raw,'verified_b');
 assert.deepEqual(game(guest),JSON.parse(seed));assert.deepEqual(game(b),JSON.parse(seed));
 // A may still flush its snapshot while React switches scope.
 a.setItem(campaign,JSON.stringify(progress));assert.deepEqual(game(b),JSON.parse(seed));
 const guestProgress=game(guest);guestProgress.completed.push('guest_only');
 guest.setItem(campaign,JSON.stringify(guestProgress));
 assert.deepEqual(game(scopeSandboxCareerStorage(raw,'verified_a')),progress);
 assert.deepEqual(game(scopeSandboxCareerStorage(raw)),guestProgress);
 assert.equal(raw.getItem(campaign),seed);
});
test('out of scope identifiers cannot pick a save and settings remain unchanged',()=>{
 const raw=storage();
 assert.throws(()=>scopeSandboxCareerStorage(raw,'guest:account:rewrite'),/Invalid signed shop profile/);
 const a=scopeSandboxCareerStorage(raw,'accountA'), b=scopeSandboxCareerStorage(raw,'accountB');
 a.setItem('camera:settings','legacy');
 assert.equal(b.getItem('camera:settings'),'legacy');
});
