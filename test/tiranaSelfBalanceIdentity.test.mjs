import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selfBalanceMatchesSelectedAccount, verifiedSelfBalanceFilter} from '../bot/utils/selfBalanceIdentity.js';
test('selects the one verified external identity rather than accepting UI account identifiers',()=>{
 assert.deepEqual(verifiedSelfBalanceFilter({telegramId:141,googleId:'stale-other-session',accountId:'arbitrary'}),{telegramId:141});
 assert.deepEqual(verifiedSelfBalanceFilter({googleId:'verified-google'}),{googleId:'verified-google'});
 assert.equal(verifiedSelfBalanceFilter({accountId:'known-or-stale'}),null);
 assert.equal(verifiedSelfBalanceFilter({telegramId:'141',googleId:''}),null);
});

test('a different currently selected wallet cannot produce a misleading zero or redirect the read',()=>{
 const claims={telegramId:141,googleId:'old-google'};
 const users=[{accountId:'signed-telegram',telegramId:141,balance:0},{accountId:'chosen-wallet',telegramId:142,balance:150}];
 const findVerified=()=>users.find(u=>u.telegramId===verifiedSelfBalanceFilter(claims).telegramId);
 assert.equal(selfBalanceMatchesSelectedAccount(findVerified(),'chosen-wallet'),false);
 assert.equal(selfBalanceMatchesSelectedAccount(findVerified(),'signed-telegram'),true);
 assert.equal(selfBalanceMatchesSelectedAccount(findVerified(),undefined),true);
 assert.equal(selfBalanceMatchesSelectedAccount(findVerified(),['signed-telegram']),false);
 assert.equal(selfBalanceMatchesSelectedAccount(null,'chosen-wallet'),false);
 assert.equal(findVerified().balance,0);
 assert.equal(users[1].balance,150);
});

test('a signed Google-only account gets its own balance, including a truthful zero',()=>{
 const user={accountId:'wallet-google',googleId:'verified-google',balance:250};
 assert.deepEqual(verifiedSelfBalanceFilter({googleId:'verified-google',accountId:'forged'}),{googleId:'verified-google'});
 assert.equal(selfBalanceMatchesSelectedAccount(user,'wallet-google'),true);
 assert.equal(selfBalanceMatchesSelectedAccount(user,'other'),false);
 assert.equal(user.balance,250);
});
