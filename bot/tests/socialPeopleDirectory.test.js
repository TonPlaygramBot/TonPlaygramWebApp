import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPeopleDirectoryFilter, projectDirectoryPerson, userIdentity, userIdentityFilter } from '../routes/socialPeopleDirectory.js';

test('only a verified account can search; input is bounded and treated literally', () => {
  const auth = { socialVerified: true, accountId: 'verified', telegramId: 7 };
  for (const q of [null, 10, ' a ', 'x'.repeat(81)]) assert.equal(buildPeopleDirectoryFilter(q, auth), null);
  assert.equal(buildPeopleDirectoryFilter('Arta', { accountId: 'unverified' }), null);
  const filter = buildPeopleDirectoryFilter(' [.*] ', auth, ['existing-account', '456', 33]);
  assert.deepEqual(filter.isBanned, { $ne: true });
  assert.deepEqual(filter.accountId, { $type: 'string', $nin: ['', 'verified', 'existing-account', '456', '33'] });
  assert.deepEqual(filter.telegramId, { $nin: [7, 456, 33] });
  const regex = filter.$or[0].firstName;
  assert.equal(regex.test('Alice'), false);
  assert.equal(regex.test('[.*] gamer'), true);
});

test('projects only display fields and one privacy-safe routing ID for Google and Telegram', () => {
  const base = { _id: 'mongo-id', firstName: 'Arta', nickname: 'ace', accountId: 'public-social-account', googleId: 'private', email: 'private', friends: ['private'], photo: 'unused' };
  assert.deepEqual(projectDirectoryPerson(base), { socialId: 'public-social-account', firstName: 'Arta', lastName: '', nickname: 'ace' });
  for (const person of [base, { ...base, telegramId: 9 }]) {
    assert.equal(projectDirectoryPerson(person).socialId, 'public-social-account');
    assert.deepEqual(userIdentityFilter(projectDirectoryPerson(person).socialId), { $or: [{ accountId: 'public-social-account' }] });
  }
  assert.equal(userIdentity(base), 'public-social-account');
  assert.equal(userIdentity({ ...base, telegramId: 9 }), 9);
});
