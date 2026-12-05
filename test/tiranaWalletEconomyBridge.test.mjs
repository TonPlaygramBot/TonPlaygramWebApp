import assert from 'node:assert/strict';
import test from 'node:test';
import {TIRANA_WALLET_ECONOMY,quoteTiranaStore} from '../bot/utils/tiranaStoreCheckout.js';
import {readStoreAmmo} from '../bot/utils/tiranaStoreAmmo.js';
import {allowsLocalArsenalSpend,isSignedShopEconomy} from '../webapp/src/games/tiranastreets-november/street-career/virtualWalletPolicy.mjs';

test('wallet quote advertises existing signed in-app TPG, never a gameplay ammo pack or local reward credit',async()=>{
 const result=await quoteTiranaStore({catalog:new Map(),load:async()=>({accountId:'fixture',balance:100}),resolveBalance:a=>a.balance});
 const {economy,spendable}=result.body;
 assert.equal(spendable,100);assert.equal(isSignedShopEconomy(economy),true);
 assert.equal(isSignedShopEconomy({...economy,currency:'TON'}),false);
 assert.equal(isSignedShopEconomy({...economy,ammo:'available'}),false);
 assert.equal(economy,TIRANA_WALLET_ECONOMY);
 const reserve=await readStoreAmmo(async()=>({accountId:'fixture',tiranaAmmoReserve:8}));
 assert.equal(reserve.body.reserve,8);
 assert.equal(reserve.body.usableInGameplay,false);
 assert.equal(reserve.body.purpose,'synthetic_reserve_test_only');
});
test('wallet build refuses local purchase dispatch while offline practice retains it',()=>{
 for(const action of ['buy:ammo:mag:test','buy:medkit','buy:armor']){
  assert.equal(allowsLocalArsenalSpend(action,true),false);
  assert.equal(allowsLocalArsenalSpend(action,false),true);
 }
 assert.equal(allowsLocalArsenalSpend('equip:test',true),true);
});
