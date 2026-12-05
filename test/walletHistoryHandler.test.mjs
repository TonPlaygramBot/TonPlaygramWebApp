import test from 'node:test';
import assert from 'node:assert/strict';
import { createWalletHistoryHandler } from '../bot/utils/walletHistoryHandler.js';

async function invoke({ claims = { telegramId: 17 }, accountId = 'wallet-alpha', record = { transactions: [] } } = {}) {
  const calls = [];
  let body;
  let status = 200;
  const headers = {};
  const res = { set(k,v) { headers[k]=v; }, status(s) { status=s; return this; }, json(x) { body=x; } };
  const handler = createWalletHistoryHandler({
    verifyRequestedIdentity: async () => { if (!claims) throw new Error('reauth'); return claims; },
    sendIdentityError: r => r.status(401).json({error:'reauthentication_required'}),
    ensureTransactionArray: user => { if (typeof user.transactions === 'string') user.transactions=JSON.parse(user.transactions); },
    readHistory: async filter => { calls.push(filter); return record; }
  });
  await handler({body:{accountId}},res,error=>{ throw error; });
  return { calls, body, status, headers };
}

test('verified Telegram Wallet returns normal Store receipt in private uncached history', async()=>{
  const row={type:'storefront',token:'TPG',amount:-100};
  const out=await invoke({record:{transactions:JSON.stringify([row])}});
  assert.deepEqual(out.calls,[{telegramId:17,accountId:'wallet-alpha'}]);
  assert.deepEqual(out.body,{transactions:[row]});
  assert.equal(out.headers['Cache-Control'],'private, no-store');
});

test('Google keeps the same response shape; owner and requested account are both applied', async()=>{
  const out=await invoke({claims:{googleId:'signed-google'},record:null});
  assert.deepEqual(out.calls,[{googleId:'signed-google',accountId:'wallet-alpha'}]);
  assert.equal(out.status,404);
});

test('missing signed proof or invalid account selector never starts a database read', async()=>{
  for (const [args,status] of [[{claims:null},401],[{claims:{}},401],[{accountId:{}},400]]) {
    const out=await invoke(args);
    assert.equal(out.status,status);
    assert.deepEqual(out.calls,[]);
  }
});
