import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSelfTpgBalanceHandler } from '../bot/utils/selfTpgBalanceHandler.js';

async function call({ claims, identityError, selected, user, dbError }) {
  const reads = [];
  const result = { status: 200, json: null };
  const reject = err => { result.error = err; };
  const handler = createSelfTpgBalanceHandler({
    verifyRequestedIdentity: async () => { if(identityError) throw identityError; return claims; },
    sendIdentityError: (res, error) => res.status(401).json({error:error?.code ?? 'reauthentication_required'}),
    readAccount: async filter => { reads.push(filter); if(dbError) throw dbError; return user; },
    resolveAccountBalance: value => value.balance
  });
  const res = {
    set(key,val) { result[key]=val; return this; },
    status(code) { result.status=code; return this; },
    json(data) { result.json=data; return this; }
  };
  await handler({ get: key => key === 'x-tpc-account-id' ? selected : undefined },res,reject);
  return { ...result, reads };
}
test('unsigned requests cannot read an account even when they supply its ID', async () => {
  const r = await call({claims:{},selected:'sample'});
  assert.equal(r.status,401); assert.deepEqual(r.reads,[]);
  assert.equal(r['Cache-Control'],'private, no-store');
});
test('signed Telegram selects the account even when Google and account hints are present', async () => {
  const r = await call({claims:{telegramId:123,googleId:'other'},selected:'sample',user:{accountId:'sample',balance:17.5}});
  assert.deepEqual(r.reads,[{telegramId:123}]);
  assert.deepEqual(r.json,{balance:17.5});
});
test('Google signed identity works and an authoritative zero remains zero', async () => {
  const r = await call({claims:{googleId:'google'},user:{accountId:'sample',balance:0}});
  assert.deepEqual(r.reads,[{googleId:'google'}]);
  assert.deepEqual(r.json,{balance:0});
});
test('wrong selected account is rejected and its balance never returned', async () => {
  const r = await call({claims:{telegramId:123},selected:'other',user:{accountId:'sample',balance:50}});
  assert.equal(r.status,409); assert.deepEqual(r.json,{error:'account_mismatch'});
  assert.deepEqual(r.reads,[{telegramId:123}]);
});
test('missing user does not silently become zero; database errors propagate', async () => {
  assert.equal((await call({claims:{telegramId:123},user:null})).status,404);
  const dbError = new Error('db');
  assert.equal((await call({claims:{telegramId:123},dbError})).error,dbError);
});
test('the old Wallet route and new game Store balance use one handler; the game calls the Store', () => {
  const code = file => readFileSync(new URL(file, import.meta.url),'utf8');
  assert.match(code('../bot/routes/account.js'),/router\.get\('\/self-tpg-balance', selfTpgBalance\)/);
  const store = code('../bot/routes/store.js');
  assert.match(store,/router\.get\('\/tirana-streets\/balance', selfTpgBalance\)/);
  assert.doesNotMatch(store,/router\.(post|put|patch)\('\/tirana-streets\/balance/);
  assert.match(store,/router\.use\('\/tirana-streets', careerStore\(\)\)/);
  const orders=code('../bot/routes/careerStore.js');
  assert.match(orders,/router\.post\('\/checkout'/);
  assert.doesNotMatch(orders,/router\.(post|put|patch)\('\/balance/);
  assert.match(code('../webapp/src/games/tiranastreets-november/weaponStoreApi.ts'),/await get\('\/api\/store\/tirana-streets\/balance'\)/);
});
