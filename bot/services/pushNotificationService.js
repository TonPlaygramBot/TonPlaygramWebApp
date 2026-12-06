import http2 from 'http2';
import { createPrivateKey, sign } from 'crypto';

function encode(value) {
  return Buffer.from(value).toString('base64url');
}

function createApnsJwt() {
  const teamId = process.env.APNS_TEAM_ID;
  const keyId = process.env.APNS_KEY_ID;
  const privateKey = process.env.APNS_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!teamId || !keyId || !privateKey) return null;
  const header = encode(JSON.stringify({ alg: 'ES256', kid: keyId }));
  const claims = encode(JSON.stringify({ iss: teamId, iat: Math.floor(Date.now() / 1000) }));
  const signature = sign('sha256', Buffer.from(`${header}.${claims}`), {
    key: createPrivateKey(privateKey),
    dsaEncoding: 'ieee-p1363'
  });
  return `${header}.${claims}.${encode(signature)}`;
}

async function sendApns(token, notification, data) {
  const jwt = createApnsJwt();
  const topic = process.env.APNS_BUNDLE_ID;
  if (!jwt || !topic) return false;
  const host = process.env.APNS_PRODUCTION === 'false'
    ? 'https://api.sandbox.push.apple.com'
    : 'https://api.push.apple.com';
  const client = http2.connect(host);
  return new Promise((resolve) => {
    const request = client.request({
      ':method': 'POST',
      ':path': `/3/device/${token}`,
      authorization: `bearer ${jwt}`,
      'apns-topic': topic,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'content-type': 'application/json'
    });
    request.setEncoding('utf8');
    request.on('response', (headers) => resolve(Number(headers[':status']) === 200));
    request.on('error', () => resolve(false));
    request.on('close', () => client.close());
    request.end(JSON.stringify({ aps: { alert: notification, sound: 'default', 'content-available': 1 }, ...data }));
  });
}

async function sendFcm(token, notification, data) {
  const key = process.env.FCM_SERVER_KEY;
  if (!key) return false;
  const response = await fetch('https://fcm.googleapis.com/fcm/send', {
    method: 'POST',
    headers: { authorization: `key=${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      to: token,
      priority: 'high',
      notification: { ...notification, sound: 'default', android_channel_id: data?.type === 'friendCall' ? 'incoming_calls' : 'default' },
      data
    })
  });
  return response.ok;
}

const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
let authClientPromise;
async function getFcmAccessToken() {
  authClientPromise ??= import('google-auth-library')
    .then(({ GoogleAuth }) => new GoogleAuth({ scopes: [FCM_SCOPE] }).getClient())
    .catch((error) => {
      authClientPromise = undefined;
      throw error;
    });
  const client = await authClientPromise;
  const { token } = await client.getAccessToken();
  return token;
}


const callRoomPattern = /^friend-call-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_RINGING_MS = 60000;

function callRemainingMs(data, now) {
  if (!callRoomPattern.test(data?.roomId ?? '') || !Number.isSafeInteger(data?.expiresAt)) return 0;
  const remaining = data.expiresAt - now();
  return remaining > 0 && remaining <= MAX_RINGING_MS ? remaining : 0;
}

export function createPushDispatcher({
  env = process.env,
  request = (...args) => fetch(...args),
  getAccessToken = getFcmAccessToken,
  now = Date.now,
  sendLegacyAndroid = sendFcm,
  sendApple = sendApns
} = {}) {
  async function sendStagingAndroidCall(token, notification, data, isRinging) {
    const projectId = String(env.FCM_V1_PROJECT_ID ?? '').trim();
    if (!/^[a-z][a-z0-9-]{4,29}$/.test(projectId) || typeof token !== 'string' || !token.trim()) return false;
    const accessToken = await getAccessToken();
    if (!accessToken || !isRinging()) return false;
    // FCM queues for a relative duration. Floor rather than round up beyond the server deadline.
    const remaining = callRemainingMs(data, now);
    const seconds = Math.floor(remaining / 1000);
    if (seconds < 1) return false;
    const response = await request('https://fcm.googleapis.com/v1/projects/' + projectId + '/messages:send', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + accessToken, 'content-type': 'application/json' },
      body: JSON.stringify({ message: {
        token,
        notification: { title: String(notification?.title ?? ''), body: String(notification?.body ?? '') },
        data: { type: 'friendCall', roomId: data.roomId, expiresAt: String(data.expiresAt) },
        android: {
          priority: 'HIGH', ttl: seconds + 's',
          notification: { sound: 'default', channel_id: 'incoming_calls', tag: `tpg-messenger-call:${data.roomId}` }
        }
      } }),
      signal: AbortSignal.timeout(Math.min(5000, remaining))
    });
    return response.ok;
  }

  return async function sendPushNotifications(pushTokens = [], notification, data = {}, { isRinging } = {}) {
    const call = data?.type === 'friendCall';
    if (call && (!callRemainingMs(data, now) || typeof isRinging !== 'function' || !isRinging())) return 0;
    const fields = call ? { type: 'friendCall', roomId: data.roomId, expiresAt: data.expiresAt } : data;
    const results = await Promise.allSettled(pushTokens.map((entry) => {
      if (entry?.platform === 'ios') return sendApple(entry.token, notification, fields);
      if (call && env.MESSENGER_CALL_FCM_STAGING_ENABLED === 'true') {
        return sendStagingAndroidCall(entry?.token, notification, fields, isRinging);
      }
      return sendLegacyAndroid(entry?.token, notification, fields);
    }));
    return results.filter((result) => result.status === 'fulfilled' && result.value).length;
  };
}

export const sendPushNotifications = createPushDispatcher();
