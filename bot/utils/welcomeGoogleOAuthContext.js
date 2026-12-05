import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const HEX = /^[a-f0-9]{64}$/;
const AGE_MS = 600_000;
const COOKIE_NAME = '__Host-tpg-welcome-oauth';
const randomToken = () => randomBytes(32).toString('base64url');
const tokenLike = value => typeof value === 'string' && TOKEN.test(value);
function tag(encoded,secret) {
  if (!Buffer.isBuffer(secret) || secret.length < 32) throw new Error('welcome_oauth_signing_key_required');
  return createHmac('sha256',secret).update('tpg-welcome-google-oauth:v1:').update(encoded).digest('hex');
}
function sameToken(a,b) {
  return tokenLike(a) && tokenLike(b) && timingSafeEqual(Buffer.from(a),Buffer.from(b));
}

/** Internal boundary only. Mint this cookie after first-party consent and
 * creation of an intent; do not expose cookie contents to browser JavaScript.
 * Pass only state and nonce to the identity provider. */
export function createWelcomeGoogleOAuthContext({secret,browserSessionId,intentToken,now=Date.now()}) {
  if (!Number.isSafeInteger(now) || now < 0 || now > Number.MAX_SAFE_INTEGER-AGE_MS ||
      !tokenLike(browserSessionId) || !tokenLike(intentToken)) throw new Error('invalid_welcome_oauth_context');
  const state = randomToken(), nonce = randomToken();
  const encoded = Buffer.from(JSON.stringify({state,nonce,browserSessionId,intentToken,createdAt:now})).toString('base64url');
  const cookie = encoded+'.'+tag(encoded,secret);
  return {state,nonce,cookie,
    setCookie:COOKIE_NAME+'='+cookie+'; Max-Age=600; Path=/; HttpOnly; Secure; SameSite=Lax'};
}

export const clearWelcomeGoogleOAuthCookie =
  COOKIE_NAME+'=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax';

/** Call after Google issuer/audience/signature/expiry verification. The nonce
 * must come from that verified payload, never a client-provided standalone claim.
 * State is the exact callback state, and browserSessionId comes from the
 * server-validated first-party session. No route or credentials here. */
export function verifyWelcomeGoogleOAuthContext({secret,cookie,state,verifiedNonce,browserSessionId,now=Date.now()}) {
  if (!Number.isSafeInteger(now) || typeof cookie!=='string' || cookie.length>1024) return null;
  const [encoded,signature,...extra]=cookie.split('.');
  if (extra.length||!/^[A-Za-z0-9_-]{1,700}$/.test(encoded)||!HEX.test(signature||'')) return null;
  const expected=tag(encoded,secret);
  if (!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(expected,'hex'))) return null;
  let payload;
  try { payload=JSON.parse(Buffer.from(encoded,'base64url').toString('utf8')); } catch {return null;}
  if (!Number.isSafeInteger(payload?.createdAt) || payload.createdAt>now || now-payload.createdAt>=AGE_MS ||
      !sameToken(state,payload.state) || !sameToken(verifiedNonce,payload.nonce) ||
      !sameToken(browserSessionId,payload.browserSessionId) || !tokenLike(payload.intentToken)) return null;
  return {browserSessionId:payload.browserSessionId,intentToken:payload.intentToken};
}
