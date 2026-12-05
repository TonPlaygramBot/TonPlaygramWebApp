import assert from 'node:assert/strict';
import test from 'node:test';
import {createGameplayBetaFinanceGate,restrictedGameplayBetaFinanceRequest} from '../bot/utils/gameplayBetaFinancePolicy.js';
const opts={TONPLAYGRAM_GAMEPLAY_BETA_FINANCE_GUARD:'true'};
const emulate=(env,method,path)=>{
 const result={continued:false},res={
  set:(name,value)=>{result.header=[name,value];return res;},
  status:(status)=>{result.status=status;return res;},
  json:(body)=>{result.body=body;return res;}
 };
 createGameplayBetaFinanceGate(env)({method,path},res,()=>{result.continued=true;});
 return result;
};
test('default remains unchanged and only explicit staging flag enables denial',()=>{
 assert.equal(emulate({},'POST','/api/store/purchase').continued,true);
 for(const value of ['false','1','TRUE',''])assert.equal(emulate({TONPLAYGRAM_GAMEPLAY_BETA_FINANCE_GUARD:value},'POST','/api/store/purchase').continued,true);
 const denied=emulate(opts,'POST','/api/store/purchase');
 assert.equal(denied.status,403);assert.equal(denied.continued,false);
 assert.deepEqual(denied.header,['Cache-Control','no-store']);
 assert.equal(denied.body.code,'gameplay_beta_finance_off');
});
test('covered checkout, transaction reconciliation, payout and transfer families are restricted',()=>{
 for(const path of ['/api/store/purchase','/api/store/purchase-v2','/api/account/store-purchase',
  '/api/account/send','/api/account/deposit','/api/account/gift','/api/account/convert-gifts',
  '/api/account/balance','/api/account/info','/api/wallet/balance','/api/wallet/transactions',
  '/api/wallet/reset','/api/wallet/deposit','/api/wallet/send','/api/wallet/withdraw',
  '/api/wallet/claim-external','/api/profile/updateBalance','/api/profile/addTransaction',
  '/api/matchmaking/reserve','/api/matchmaking/release','/api/matchmaking/settle','/api/referral/claim','/api/airdrop/grant','/api/airdrop/grant-all'])
   assert.equal(restrictedGameplayBetaFinanceRequest('POST',path),true,path);
 assert.equal(restrictedGameplayBetaFinanceRequest('POST','/API/Store/Purchase-V2/'),true);
 for(const method of ['GET','HEAD','POST'])assert.equal(restrictedGameplayBetaFinanceRequest(method,'/api/store/tirana-streets/checkout/ammo'),true);
 assert.equal(restrictedGameplayBetaFinanceRequest('HEAD','/api/wallet/deposit-address'),true);
 assert.equal(restrictedGameplayBetaFinanceRequest('GET','/api/wallet/deposit-address'),true);
});
test('signed balance, sign-in, profile and guest gameplay continue to their handlers',()=>{
 for(const [method,path] of [['GET','/api/store/tirana-streets/balance'],['GET','/api/account/self-tpg-balance'],
  ['POST','/api/account/create'],['GET','/games/kartroyale/lobby'],['GET','/games/tiranastreets/lobby'],
  ['GET','/api/version'],['POST','/api/matchmaking/session'],['POST','/api/profile/get']])
   assert.equal(emulate(opts,method,path).continued,true,path);
});
