import assert from 'node:assert/strict';
import test from 'node:test';
import { createMessengerPushDeviceHandlers } from '../routes/messengerPushDeviceHandlers.js';

const syntheticToken = 'synthetic_device_token_only_for_test_123';
const uuid = 'a54aa1ff-2edb-4a2b-811f-febcde88ead2';
const nextUuid = 'dfa82c42-2915-4e2e-8bc4-1ba43ce4cca8';
const stamp = Date.UTC(2026, 11, 5);
function mockDevices() {
  const records = new Map();
  const matches = (row, filter) => row &&
    Object.keys(filter).every((key) => row[key] === filter[key]);
  return {
    records,
    async findOneAndUpdate(filter, { $set }) {
      const row = records.get(filter._id);
      if (row && !matches(row, filter)) throw Object.assign(new Error('conflict'), { code: 11000 });
      records.set(filter._id, { _id: filter._id, ...$set });
    },
    async updateOne(filter, { $set, $unset }) {
      const row = records.get(filter._id);
      if (row && !matches(row, filter)) throw Object.assign(new Error('conflict'), { code: 11000 });
      const updated = row ?? { ...filter };
      Object.assign(updated, $set);
      for (const key of Object.keys($unset)) delete updated[key];
      records.set(filter._id, updated);
    }
  };
}
function fixture(enabled) {
  const devices = mockDevices();
  const handlers = createMessengerPushDeviceHandlers({ devices, now: () => stamp, enabled: () => enabled });
  return {
    devices,
    async invoke(method, accountId = 'owner-A', override = {}, auth = { socialVerified: true, accountId }) {
      const result = { code: 200 };
      const req = { auth, socialUser: { accountId }, body: { token: syntheticToken, registrationId: uuid, optIn: true, ...override } };
      const res = {
        status(code) { result.code = code; return this; },
        json(body) { result.body = body; },
        end() {}
      };
      await handlers[method](req, res);
      return result;
    }
  };
}

test('explicit opt-in and signed social identity are required; disabled route does not write', async () => {
  const disabled = fixture(false);
  assert.equal((await disabled.invoke('bind')).code, 404);
  assert.equal(disabled.devices.records.size, 0);
  const f = fixture(true);
  assert.equal((await f.invoke('bind', 'owner-A', {}, { accountId: 'owner-A' })).code, 401);
  assert.equal((await f.invoke('bind', 'owner-A', {}, { socialVerified: true, accountId: 'other' })).code, 401);
  assert.equal((await f.invoke('bind', 'owner-A', { optIn: false })).code, 400);
  assert.equal((await f.invoke('bind', 'owner-A', { token: syntheticToken + ' ' })).code, 400);
  assert.equal(f.devices.records.size, 0);
});

test('renewal is idempotent for the verified account and the same registration', async () => {
  const f = fixture(true);
  for (const override of [{ accountId: 'ignored-body-field' }, {}]) {
    const result = await f.invoke('bind', 'owner-A', override);
    assert.deepEqual(result, { code: 200, body: { registered: true, expiresAt: '2027-01-04T00:00:00.000Z' } });
    assert.ok(!JSON.stringify(result).includes(syntheticToken));
  }
  const [record] = f.devices.records.values();
  assert.equal(f.devices.records.size, 1);
  assert.equal(record.accountId, 'owner-A');
  assert.equal(record._id.length, 64);
});

test('revoke is owner- and registration-scoped; switch requires a rotated token', async () => {
  const f = fixture(true);
  await f.invoke('bind');
  assert.equal((await f.invoke('bind', 'owner-B')).code, 409);
  assert.equal((await f.invoke('revoke', 'owner-B')).code, 204);
  assert.equal((await f.invoke('revoke', 'owner-A', { registrationId: nextUuid })).code, 204);
  assert.equal([...f.devices.records.values()][0].token, syntheticToken);
  assert.equal((await f.invoke('revoke')).code, 204);
  assert.equal((await f.invoke('revoke')).code, 204);
  const [record] = f.devices.records.values();
  assert.equal(record.revoked, true);
  assert.equal(record.token, undefined);
  assert.equal((await f.invoke('bind')).code, 409);
  assert.equal((await f.invoke('bind', 'owner-B', { registrationId: nextUuid })).code, 409);
  const rotated = { token: syntheticToken + '-rotated', registrationId: nextUuid };
  assert.equal((await f.invoke('bind', 'owner-B', rotated)).code, 200);
});

test('logout before a delayed bind leaves an owner-scoped tombstone', async () => {
  const f = fixture(true);
  assert.equal((await f.invoke('revoke')).code, 204);
  assert.equal((await f.invoke('bind')).code, 409);
  const [record] = f.devices.records.values();
  assert.equal(record.revoked, true);
  assert.equal(record.token, undefined);
});
