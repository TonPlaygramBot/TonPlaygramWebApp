import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyBaseEligibility,completeWelcomeAccount,DEADLINE,verifiedWelcomeSignupKey} from '../bot/utils/welcomeBonusSettlement.js';
const start=Date.parse('2026-12-04T00:00:00Z'),now=start+200;
const old={accountId:'old',walletAddress:'fixture',googleId:'fixture',createdAt:new Date(start-50)};
test('existing verified-provider cohorts include Google and Telegram and reject provision-only stubs',()=>{
  assert.equal(classifyBaseEligibility(old,null,start,now),'existing');
  assert.equal(classifyBaseEligibility({...old,googleId:null,telegramId:10},null,start,now),'existing');
  for(const override of [{isBanned:true},{isSystem:true},{walletAddress:null},{googleId:null},{createdAt:null}])
    assert.equal(completeWelcomeAccount({...old,...override}),false);
});
test('new accounts need server-owned completion in the campaign window',()=>{
  const fresh={...old,createdAt:new Date(start+50),referredBy:'not-proof'};
  assert.equal(classifyBaseEligibility(fresh,null,start,now),null);
  assert.equal(classifyBaseEligibility(fresh,{completedAt:new Date(start+100)},start,now),'verified_signup');
  assert.equal(classifyBaseEligibility(fresh,{completedAt:new Date(DEADLINE)},start,DEADLINE),null);
  assert.equal(classifyBaseEligibility(fresh,{completedAt:new Date(now+1)},start,now),null);
  assert.equal(classifyBaseEligibility(old,null,start,start-1),null);
  assert.match(verifiedWelcomeSignupKey('immutable'), /signup:immutable$/);
});
