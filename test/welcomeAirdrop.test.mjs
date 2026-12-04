import test from 'node:test';
import assert from 'node:assert/strict';
import { eligibleWelcomeAccount,validEarnTourAnswers,welcomeCampaign,welcomeInvite,WELCOME_DEADLINE } from '../bot/utils/welcomeAirdrop.js';
const start=Date.parse('2026-12-04T09:00:00Z');
const end=Date.parse(WELCOME_DEADLINE);
const setup={TPG_WELCOME_ENABLED:'true',TPG_WELCOME_STARTS_AT:new Date(start).toISOString(),
 TPG_WELCOME_CAP:'30000'};
const user=(createdAt,value={})=>({createdAt:new Date(createdAt),...value});
test('nothing runs without the active window and sufficient budget',()=>{
 for(const mutation of [{TPG_WELCOME_ENABLED:'false'},{TPG_WELCOME_CAP:'NaN'},{TPG_WELCOME_CAP:'14999'},{TPG_WELCOME_STARTS_AT:''}]){
  assert.equal(welcomeCampaign({...setup,...mutation},start+1).redeemable,false);
 }
 assert.equal(welcomeCampaign(setup,start-1).active,false);
 assert.equal(welcomeCampaign(setup,start).active,true);
 assert.equal(welcomeCampaign(setup,end-1).active,true);
 assert.equal(welcomeCampaign(setup,end).active,false);
});
test('new accounts before midnight can still claim after cutoff; future and banned accounts cannot',()=>{
 const c=welcomeCampaign(setup,end+1);
 assert.equal(eligibleWelcomeAccount(user(start),c,end+1),true);
 assert.equal(eligibleWelcomeAccount(user(end-1),c,end+1),true);
 assert.equal(eligibleWelcomeAccount(user(start-1),c,end+1),false);
 assert.equal(eligibleWelcomeAccount(user(end),c,end+1),false);
 assert.equal(eligibleWelcomeAccount(user(start,{isBanned:true}),c,end+1),false);
 assert.equal(eligibleWelcomeAccount(user(start+100),welcomeCampaign(setup,start),start),false);
});
test('inviter input is optional, length and character bounded',()=>{
 assert.equal(welcomeInvite(undefined),'');assert.equal(welcomeInvite('link_123'),'link_123');
 for(const code of [{},123,'abc?x=1','a'.repeat(101)])assert.throws(()=>welcomeInvite(code),{code:'invalid_invite'});
});

test('the first-party exercise rejects bypass flags, extra and incorrect answers',()=>{
  assert.equal(validEarnTourAnswers({verified:true}),false);
  assert.equal(validEarnTourAnswers(['tasks','mining','after_signup']),false);
  assert.equal(validEarnTourAnswers(['tasks','mining','after_verified_task','extra']),false);
  assert.equal(validEarnTourAnswers(['tasks','mining','after_verified_task']),true);
});
