import test from 'node:test';
import assert from 'node:assert/strict';
import { createWelcomeGoogleIntent, recordWelcomeGoogleSignup } from '../bot/utils/welcomeGoogleSignup.js';
const now = Date.parse('2026-12-05T08:00:00Z'), startsAt = now - 1000;
const browser = 'A'.repeat(43), differentBrowser = 'B'.repeat(43);
const account = {_id:'new',googleId:'verified-google',accountId:'account-new',walletAddress:'fake',createdAt:new Date(now)};
const inviter = {...account,_id:'old',accountId:'account-old',googleId:'different-google',createdAt:new Date(now-100)};
const build = () => {
  const session = {inTransaction:()=>true}, intents = new Map(), proofs = new Map();
  let eligibleInviter = inviter;
  const db = {collection(name){
    if(name==='users') return {async findOne(filter,options){
      if(filter._id)assert.equal(options.session,session);
      return filter.referralCode==='friend'||filter._id===inviter._id ? eligibleInviter : null;
    }};
    if(name==='welcome_bonus_google_intents') return {
      async insertOne(doc){intents.set(doc._id,doc);},
      async findOneAndDelete(filter,options){
        assert.equal(options.session,session);assert.equal(options.includeResultMetadata,false);
        const doc=intents.get(filter._id);
        if(!doc||doc.browser!==filter.browser||doc.expiresAt<=filter.expiresAt.$gt)return null;
        intents.delete(filter._id);
        return doc;
      }
    };
    assert.equal(name,'welcome_bonus_verified_signups');
    return {
      async findOne({_id},options){assert.equal(options.session,session);return proofs.get(_id);},
      async insertOne(doc,options){assert.equal(options.session,session);assert.equal(proofs.has(doc._id),false);proofs.set(doc._id,doc);}
    };
  }};
  return {intents,proofs,banInviter:()=>{eligibleInviter={...inviter,isBanned:true};},
    issue:(args={})=>createWelcomeGoogleIntent({db,browserSessionId:browser,referralCode:'friend',now,startsAt,...args}),
    record:(args={})=>recordWelcomeGoogleSignup({db,session,account,verifiedGoogleId:account.googleId,browserSessionId:browser,startsAt,now,...args})
  };
};
test('Google invite stores only hashes and binds to its first-party session',async()=>{
  const f=build(), intentToken=await f.issue();
  assert.match(intentToken,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(f.intents.has(intentToken),false);
  assert.notEqual([...f.intents.values()][0].browser,browser);
  assert.equal(await f.record({intentToken,browserSessionId:differentBrowser,account:{...account,_id:'other'}}),'recorded');
  assert.equal(f.intents.size,1);
  assert.equal(await f.record({intentToken}),'recorded');
  assert.deepEqual([...f.proofs.values()].map(x=>x.inviterId),[null,'old']);
  assert.equal(f.intents.size,0);
});
test('immutable retry does not consume a second invite; spent invite cannot reward twice',async()=>{
  const f=build(), token=await f.issue(), replacement=await f.issue();
  assert.equal(await f.record({intentToken:token}),'recorded');
  assert.equal(await f.record({intentToken:replacement}),'already_recorded');
  assert.equal(f.intents.size,1);
  assert.equal(await f.record({intentToken:token,account:{...account,_id:'later'}}),'recorded');
  assert.deepEqual([...f.proofs.values()].map(x=>x.inviterId),['old',null]);
});
test('expired, malformed, identity-mismatched and banned inviter cases fail closed',async()=>{
  const f=build(), token=await f.issue();
  assert.equal(await f.issue({browserSessionId:null}),null);
  assert.equal(await f.record({intentToken:token,verifiedGoogleId:'wrong'}),'not_verified');
  await assert.rejects(f.record({session:{inTransaction:()=>false}}),/requires_provision_transaction/);
  assert.equal(await f.record({intentToken:token,now:now+600_000}),'recorded');
  assert.equal([...f.proofs.values()][0].inviterId,null);
  const g=build(), second=await g.issue();g.banInviter();
  assert.equal(await g.record({intentToken:second}),'recorded');
  assert.equal([...g.proofs.values()][0].inviterId,null);
});
