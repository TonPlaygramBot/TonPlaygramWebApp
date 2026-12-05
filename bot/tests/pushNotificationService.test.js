import assert from 'node:assert/strict';
import test from 'node:test';
import { createFcmSender } from '../services/pushNotificationService.js';

test('FCM v1 sends calls to incoming_calls with a short expiry', async () => {
  const requests = [];
  const send = createFcmSender({
    env: { FCM_V1_PROJECT_ID: 'example-messenger' },
    getAccessToken: async () => 'mock-access-token',
    request: async (...args) => { requests.push(args); return { ok: true }; }
  });
  assert.equal(await send('device-token', { title: 'Incoming call', body: 'Open Messenger' },
    { type: 'friendCall', roomId: 123, video: true, 'google.bad': 'not forwarded', nested: {} }), true);
  const [[url, options]] = requests;
  assert.equal(url, 'https://fcm.googleapis.com/v1/projects/example-messenger/messages:send');
  assert.equal(options.headers.authorization, 'Bearer mock-access-token');
  assert.equal(options.method, 'POST');
  const { message } = JSON.parse(options.body);
  assert.equal(message.token, 'device-token');
  assert.deepEqual(message.data, { type: 'friendCall', roomId: '123', video: 'true' });
  assert.deepEqual(message.notification, { title: 'Incoming call', body: 'Open Messenger' });
  assert.deepEqual(message.android, {
    priority: 'HIGH', ttl: '30s', notification: { sound: 'default', channel_id: 'incoming_calls' }
  });
});

test('regular invites keep the default channel and HTTP rejection is not a success', async () => {
  const send = createFcmSender({
    env: { FCM_V1_PROJECT_ID: 'example-messenger' },
    getAccessToken: async () => 'mock-access-token',
    request: async (_url, options) => {
      const { android } = JSON.parse(options.body).message;
      assert.equal(android.notification.channel_id, 'default');
      assert.equal(android.ttl, undefined);
      return { ok: false, status: 403 };
    }
  });
  assert.equal(await send('device-token', { title: 'Invite' }, { type: 'gameInvite' }), false);
});

test('missing provider settings, empty tokens or missing OAuth never send', async () => {
  const unexpected = async () => assert.fail('unexpected provider call');
  for (const env of [{}, { FCM_SERVER_KEY: 'retired-key' }, { FCM_V1_PROJECT_ID: 'bad/project' }]) {
    const send = createFcmSender({ env, getAccessToken: unexpected, request: unexpected });
    assert.equal(await send('device-token', {}), false);
  }
  const env = { FCM_V1_PROJECT_ID: 'example-messenger' };
  assert.equal(await createFcmSender({ env, getAccessToken: unexpected, request: unexpected })(' ', {}), false);
  assert.equal(await createFcmSender({ env, getAccessToken: async () => null, request: unexpected })('device-token', {}), false);
});
