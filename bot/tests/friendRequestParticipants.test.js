import assert from 'node:assert/strict';
import test from 'node:test';
import { friendRequestParticipantFilter, resolveRequestParticipants } from '../routes/friendRequestParticipants.js';

test('only safe positive numeric Telegram IDs reach the numeric mongodb query',()=>{
  const filter=friendRequestParticipantFilter([
    {from:42,to:'account-uuid'},
    {from:'44',to:'9007199254740993'},
    {from:42,to:''},
    {from:null,to:{}}
  ]);
  assert.deepEqual(filter,{$or:[
    {telegramId:{$in:[42,44]}},
    {accountId:{$in:['42','account-uuid','44','9007199254740993']}}
  ]});
});

test('keeps Telegram and account routing distinct when the text collides',()=>{
  const telegram={telegramId:42,accountId:'tg-account'};
  const legacy={accountId:'42'};
  const opaque={accountId:'account-uuid'};
  const find=resolveRequestParticipants([telegram,legacy,opaque]);
  assert.equal(find(42),telegram);
  assert.equal(find('42'),legacy);
  assert.equal(find('account-uuid'),opaque);
  assert.equal(resolveRequestParticipants([telegram])('42'),telegram);
  assert.equal(find('missing'),undefined);
});
