import test from 'node:test';
import assert from 'node:assert/strict';
import {createCampaign,CHAPTER_IDS,STREET_SAVE_KEY} from '../webapp/src/games/tiranastreets-november/street-career/campaignCore.mjs';
import {careerStorage,selectedCareerAccount,matchesCareerAccount} from '../webapp/src/games/tiranastreets-november/street-career/careerStorage.mjs';
import {saveCareerPack} from '../webapp/src/games/tiranastreets-november/street-career/packDelivery.mjs';
import {CAREER_PRODUCTS} from '../webapp/src/games/tiranastreets-november/careerProducts.mjs';
import {WEAPONS,STARTER_WEAPON} from '../webapp/src/games/tiranastreets-november/shared/weapons.mjs';

const campaign=createCampaign(CHAPTER_IDS.map(id=>({id})),WEAPONS,STARTER_WEAPON);
const {weaponId,rounds}=CAREER_PRODUCTS.get('pack-'+STARTER_WEAPON);
const pack={weaponId,rounds,receiptId:'career-'+'c'.repeat(64)};
function memory(){
 const data=new Map();
 return {
  getItem:key=>data.get(key)??null,
  setItem:(key,value)=>{data.set(key,value);},
  select:id=>{
   if(id)data.set('accountId',id);else data.delete('accountId');
  }
 };
}
const bind=raw=>careerStorage(raw,selectedCareerAccount(raw));

test('first signed player inherits legacy progress, later accounts and the guest remain isolated',()=>{
 const raw=memory(),legacy=campaign.fresh();
 legacy.loadout.cash=123;
 legacy.completed=['first-shift'];
 assert.ok(campaign.save(bind(raw),legacy));
 const original=raw.getItem(STREET_SAVE_KEY);
 raw.select('one');
 const one=bind(raw),profile=campaign.load(one);
 assert.deepEqual(profile.completed,['first-shift']);
 assert.equal(profile.loadout.cash,123);
 assert.equal(raw.getItem(STREET_SAVE_KEY),original);
 const before=profile.loadout.inventory[weaponId].reserve;
 assert.ok(saveCareerPack(profile.loadout,profile,pack,()=>campaign.save(one,profile)));
 one.setItem('tirana-streets:street-settings:v1','prefs');
 raw.select('two');
 const two=bind(raw);
 assert.deepEqual(campaign.load(two),campaign.fresh());
 assert.equal(two.getItem('tirana-streets:street-settings:v1'),'prefs');
 const other=campaign.fresh();
 other.loadout.cash=456;
 assert.ok(campaign.save(two,other));
 // A late dispose from account one cannot overwrite the next account.
 assert.ok(campaign.save(one,profile));
 assert.deepEqual(campaign.load(two),other);
 raw.select('one');
 const loaded=campaign.load(bind(raw));
 assert.equal(loaded.lastPack,pack.receiptId);
 assert.equal(loaded.loadout.inventory[weaponId].reserve,before+rounds);
 assert.ok(saveCareerPack(loaded.loadout,loaded,pack,()=>assert.fail('duplicate write')));
 raw.select(null);
 assert.equal(raw.getItem(STREET_SAVE_KEY),original);
 assert.deepEqual(campaign.load(bind(raw)),legacy);
});

test('late grants require a signed account, the selected account and the original runtime owner to agree',()=>{
 const raw=memory();
 assert.equal(matchesCareerAccount(raw,undefined,'one'),false);
 raw.select('one');
 const owner=selectedCareerAccount(raw),bound=bind(raw);
 assert.equal(matchesCareerAccount(bound,owner,'one'),true);
 assert.equal(matchesCareerAccount(bound,owner,'two'),false);
 raw.select('two');
 for(const id of ['one','two'])assert.equal(matchesCareerAccount(bound,owner,id),false);
 raw.select(null);
 assert.equal(matchesCareerAccount(bound,owner,'one'),false);
 assert.equal(selectedCareerAccount({getItem(){throw Error('blocked');}}),undefined);
});

test('failed migration preserves the guest and is recoverable by the original player',()=>{
 const raw=memory(),legacy=campaign.fresh();
 legacy.loadout.cash=951;
 campaign.save(raw,legacy);
 raw.select('one');
 const write=raw.setItem;
 raw.setItem=(key,value)=>{
  if(key.includes(':account:'))throw Error('quota');
  write(key,value);
 };
 const one=bind(raw);
 assert.deepEqual(campaign.load(one),legacy);
 assert.equal(campaign.save(one,legacy),false);
 raw.setItem=write;
 assert.deepEqual(campaign.load(bind(raw)),legacy);
 assert.ok(campaign.save(bind(raw),legacy));
 raw.select(null);
 assert.deepEqual(campaign.load(bind(raw)),legacy);
});

test('a paid refill cannot be consumed inside a reversible mission checkpoint',()=>{
 const profile=campaign.begin(campaign.fresh(),'first-shift');
 assert.ok(profile.active);
 const before=JSON.stringify(profile);
 assert.equal(saveCareerPack(profile.loadout,profile,pack,()=>assert.fail('must remain pending')),false);
 assert.equal(JSON.stringify(profile),before);
});
