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

export function createFcmSender({
  env = process.env,
  request = (...args) => fetch(...args),
  getAccessToken = getFcmAccessToken
} = {}) {
  return async function sendFcm(token, notification, data) {
    const projectId = String(env.FCM_V1_PROJECT_ID ?? '').trim();
    if (!/^[a-z][a-z0-9-]{4,29}$/.test(projectId) || typeof token !== 'string' || !token.trim()) {
      return false;
    }
    const accessToken = await getAccessToken();
    if (!accessToken) return false;

    const fields = Object.fromEntries(Object.entries(data ?? {})
      .filter(([key, value]) => !/^(?:from$|message_type$|google\.|gcm\.)/.test(key) &&
        ['string', 'number', 'boolean'].includes(typeof value))
      .map(([key, value]) => [key, String(value)]));
    const incomingCall = fields.type === 'friendCall';
    const payload = {
      token,
      notification: {
        title: String(notification?.title ?? ''),
        body: String(notification?.body ?? '')
      },
      data: fields,
      android: {
        priority: 'HIGH',
        ...(incomingCall ? { ttl: '30s' } : {}),
        notification: { sound: 'default', channel_id: incomingCall ? 'incoming_calls' : 'default' }
      }
    };
    const response = await request(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ message: payload }),
      signal: AbortSignal.timeout(5000)
    });
    return response.ok;
  };
}

const sendFcm = createFcmSender();

export async function sendPushNotifications(pushTokens = [], notification, data = {}) {
  const results = await Promise.allSettled(pushTokens.map((entry) => {
    if (entry?.platform === 'ios') return sendApns(entry.token, notification, data);
    return sendFcm(entry?.token, notification, data);
  }));
  return results.filter((result) => result.status === 'fulfilled' && result.value).length;
}
