import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { isRetiredArenaFurniture as retired } from '../webapp/src/config/retiredArenaFurniture.js';

test('withdraw only the replaced furniture for the five matched tabletop routes', () => {
  for (const item of [
    {slug:'murlanroyale',type:'tables',optionId:'WoodenTable_02'},
    {slug:'snake',type:'tables',optionId:'WoodenTable_02'},
    {slug:'snake',type:'stools',optionId:'dining_chair_02'},
    {slug:'domino-royal',type:'tableTheme',optionId:'gallinera_table'},
    {slug:'texasholdem',type:'chairTheme',optionId:'ArmChair_01'},
    {slug:'ludobattleroyal',type:'stools',optionId:'dining_chair_02'}
  ]) assert.equal(retired(item), true);
  for (const item of [
    {slug:'poolroyale',type:'chairTheme',optionId:'ArmChair_01'},
    {slug:'texasholdem',type:'chairTheme',optionId:'slate'},
    {slug:'murlanroyale',type:'tables',optionId:'murlan-default'},
    {slug:'snake',type:'tableFinish',optionId:'WoodenTable_02'},
    {slug:'domino-royal',type:'tableWood',optionId:'oakVeneer01'},
    {slug:'ludobattleroyal',type:'tableCloth',optionId:'emerald'},
    {slug:'chessbattleroyal',type:'tableFinish'},
    {slug:'texasholdem',type:'cards'},
    {slug:'texasholdem',type:'tableShape'},
    {slug:'ludobattleroyal',type:'tokenStyle'},
    {slug:'murlanroyale',type:'tableShape'},
    {slug:'domino-royal',type:'dominoStyle'},
    {slug:'arena-signature',type:'furnitureSet'},
    {slug:'__proto__',type:'stools'}, null
  ]) assert.equal(retired(item), false);
});

test('mounted purchase endpoint rejects a stale mixed basket before debit/grant', async t => {
  const {default: express} = await import('express');
  const {once} = await import('node:events');
  const {default: store} = await import('../bot/routes/store.js');
  const {createMemoryUser, findMemoryUser, deleteMemoryUser} = await import('../bot/utils/memoryUserStore.js');
  const oldMongo = process.env.MONGO_URI;
  const oldToken = process.env.API_AUTH_TOKEN;
  process.env.MONGO_URI = 'memory';
  process.env.API_AUTH_TOKEN = 'arena-retirement-test-fixture-only';
  t.after(() => {
    if (oldMongo == null) delete process.env.MONGO_URI; else process.env.MONGO_URI = oldMongo;
    if (oldToken == null) delete process.env.API_AUTH_TOKEN; else process.env.API_AUTH_TOKEN = oldToken;
  });
  const user = createMemoryUser({ accountId: 'arena-retirement-user-fixture', balance: 500, tableUnlockMarker: ['keep'] });
  t.after(() => deleteMemoryUser(user.accountId));
  const app = express(); app.use(express.json()); app.use('/api/store', store);
  const server = app.listen(0,'127.0.0.1'); await once(server,'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const order = items => fetch('http://127.0.0.1:' + server.address().port + '/api/store/purchase-v2', {
    method:'POST', headers:{'content-type':'application/json', authorization:'Bearer arena-retirement-test-fixture-only'},
    body:JSON.stringify({ accountId:user.accountId, bundle:{items} })
  });
  const unaffected = {slug:'poolroyale',type:'cueStyle',optionId:'carbon-matrix',price:40};
  const retiredItem = {slug:'domino-royal',type:'chairTheme',optionId:'ArmChair_01',price:60};
  assert.equal((await order([unaffected, retiredItem])).status, 410);
  assert.equal((await order([{...retiredItem, slug:'snake', type:'stools'}])).status, 410);
  assert.equal(findMemoryUser(user).balance, 500);
  assert.equal(findMemoryUser(user).transactions.length, 0);
  assert.deepEqual(findMemoryUser(user).tableUnlockMarker, ['keep']);
  assert.equal((await order([unaffected])).status, 200);
  assert.equal(findMemoryUser(user).balance, 460);
});
