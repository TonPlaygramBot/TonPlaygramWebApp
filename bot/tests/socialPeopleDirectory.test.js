import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPeopleDirectoryFilter, projectDirectoryPerson, projectPrivateDirectoryRequest, userIdentity, userIdentityFilter } from '../routes/socialPeopleDirectory.js';

test('only a verified account can search; input is bounded and treated literally', () => {
  const auth = { socialVerified: true, accountId: 'verified', telegramId: 7 };
  for (const q of [null, 10, ' a ', 'x'.repeat(81)]) assert.equal(buildPeopleDirectoryFilter(q, auth), null);
  assert.equal(buildPeopleDirectoryFilter('Arta', { accountId: 'unverified' }), null);
  const filter = buildPeopleDirectoryFilter(' [.*] ', auth, ['existing-account', '456', 33]);
  assert.deepEqual(filter.isBanned, { $ne: true });
  assert.deepEqual(filter.accountId, { $type: 'string', $nin: ['', 'verified', 'existing-account', '456', '33'] });
  assert.deepEqual(filter.telegramId, { $nin: [7, 456, 33] });
  assert.equal(filter.$or, undefined);
  assert.ok(filter.messengerDirectoryHandle.test('d_'+ 'H'.repeat(32)));
  const regex = filter.nickname;
  assert.equal(regex.test('Alice'), false);
  assert.equal(regex.test('[.*] gamer'), true);
});

test('directory and pending projections never return a wallet alias, numeric ID, provider name or photo', () => {
  const handle='d_'+'H'.repeat(32);
  const base={_id:'internal-oid',accountId:'wallet-linked-alias',telegramId:1234,firstName:'Provider',lastName:'Name',
    nickname:'Screen nickname',photo:'example-photo',messengerDirectoryHandle:handle};
  assert.deepEqual(projectDirectoryPerson(base), {directoryHandle:handle,nickname:'Screen nickname'});
  assert.deepEqual(projectDirectoryPerson({...base,messengerDirectoryHandle:'wallet-linked-alias'}), {directoryHandle:'',nickname:'Screen nickname'});
  const pending={_id:'req',status:'pending',from:'wallet-linked-alias',to:1234};
  assert.deepEqual(projectPrivateDirectoryRequest(pending,base,true),
    {requestId:'req',status:'pending',createdAt:undefined,direction:'outgoing',displayName:'Screen nickname',directoryHandle:handle});
  assert.deepEqual(projectPrivateDirectoryRequest(pending,{...base,nickname:'',messengerDirectoryHandle:null},false),
    {requestId:'req',status:'pending',createdAt:undefined,direction:'incoming',displayName:'Player'});
});
