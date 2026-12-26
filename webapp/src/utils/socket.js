import { io } from 'socket.io-client';
import { API_BASE_URL } from './api.js';
import { loadGoogleCredential } from './google.js';

function normalizePath(path) {
  if (!path) return '/socket.io';
  const trimmed = String(path).trim();
  if (!trimmed) return '/socket.io';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function normalizeBaseUrl(rawUrl) {
  const fallback = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
  if (!rawUrl) return fallback;

  try {
    const parsed = new URL(rawUrl, fallback);
    parsed.pathname = '';
    parsed.search = '';
    parsed.hash = '';

    if (typeof window !== 'undefined' && window.location.protocol === 'https:' && parsed.protocol === 'http:') {
      parsed.protocol = 'https:';
    }

    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return rawUrl.replace(/\/+$/, '') || fallback;
  }
}

function loadMetaEnv() {
  try {
    // Literal import.meta.env lets Vite inject the Android socket endpoint.
    const resolved = import.meta.env;
    if (resolved && typeof resolved === 'object') return resolved;
  } catch {
    // ignore
  }
  return {};
}

function getTelegramInitData() {
  if (typeof window === 'undefined') return '';
  return window?.Telegram?.WebApp?.initData || '';
}

function getStoredAccountId() {
  if (typeof window === 'undefined') return '';
  return window?.localStorage?.getItem('accountId') || '';
}

function getStoredGoogleId() {
  if (typeof window === 'undefined') return '';
  const direct = window?.localStorage?.getItem('googleId') || '';
  if (direct) return direct;
  try {
    const rawProfile = window?.localStorage?.getItem('googleProfile');
    if (!rawProfile) return '';
    const parsed = JSON.parse(rawProfile);
    return parsed?.id ? String(parsed.id) : '';
  } catch {
    return '';
  }
}

function buildSocketAuthPayload() {
  const initData = getTelegramInitData();
  const accountId = getStoredAccountId();
  const googleId = getStoredGoogleId();
  const googleIdToken = loadGoogleCredential();
  return {
    ...(initData ? { initData } : {}),
    ...(accountId ? { accountId } : {}),
    ...(googleId ? { googleId } : {}),
    ...(googleIdToken ? { googleIdToken } : {})
  };
}

// Read only the current proof; do not change cached account/handshake identity.
export function getCurrentSocialCallProof() {
  const initData=getTelegramInitData();
  const googleIdToken=loadGoogleCredential();
  return {...(initData?{initData}:{}),...(googleIdToken?{googleIdToken}:{})};
}

function isSameIdentity(currentAuth, nextAuth) {
  const currentAccountId = String(currentAuth?.accountId || '');
  const nextAccountId = String(nextAuth?.accountId || '');
  const currentGoogleId = String(currentAuth?.googleId || '');
  const nextGoogleId = String(nextAuth?.googleId || '');
  const currentInit = String(currentAuth?.initData || '');
  const nextInit = String(nextAuth?.initData || '');
  return (
    currentAccountId === nextAccountId &&
    currentGoogleId === nextGoogleId &&
    String(currentAuth?.googleIdToken || '') === String(nextAuth?.googleIdToken || '') &&
    currentInit === nextInit
  );
}

function deriveSocketPathFromApiBase(rawUrl) {
  if (!rawUrl) return '/socket.io';
  const fallback = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';

  try {
    const parsed = new URL(rawUrl, fallback);
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (!cleanPath || cleanPath === '/') return '/socket.io';

    // Most deployments expose REST APIs under `/api` but keep Socket.IO on the
    // default `/socket.io` endpoint. If we blindly append to `/api`, clients
    // attempt `/api/socket.io` and fail to connect.
    const baseWithoutApiSuffix = cleanPath.replace(/\/api(?:\/v\d+)?$/i, '');
    if (!baseWithoutApiSuffix || baseWithoutApiSuffix === '/') return '/socket.io';
    return `${baseWithoutApiSuffix}/socket.io`;
  } catch {
    return '/socket.io';
  }
}

function resolveSocketConfig() {
  const metaEnv = loadMetaEnv();
  const explicitUrl = metaEnv.VITE_SOCKET_URL;
  const explicitPath = metaEnv.VITE_SOCKET_PATH;

  const url = normalizeBaseUrl(explicitUrl || API_BASE_URL);
  const path = explicitPath
    ? normalizePath(explicitPath)
    : normalizePath(deriveSocketPathFromApiBase(API_BASE_URL));

  const options = {
    path,
    transports: ['websocket', 'polling'],
    auth: (cb) => cb(buildSocketAuthPayload()),
    reconnectionAttempts: 8,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5000,
    timeout: 20000
  };

  return { url, options };
}

const { url, options } = resolveSocketConfig();

export const socket = io(url, options);

export function refreshSocketAuthIdentity(patch = {}, { reconnect = false } = {}) {
  const base = buildSocketAuthPayload();
  const nextAuth = {
    ...base,
    ...patch
  };
  const changed = !isSameIdentity(socket.auth, nextAuth);
  if (changed) {
    socket.auth = nextAuth;
  }
  if (reconnect) {
    if (socket.connected && changed) {
      socket.disconnect();
      socket.connect();
    } else if (!socket.connected) {
      socket.connect();
    }
  }
  return nextAuth;
}

// Reauthenticate only the social channel without disconnecting active games.
if (typeof window !== 'undefined') {
  window.addEventListener('social-auth-changed', () => {
    const auth = refreshSocketAuthIdentity();
    if (socket.connected) socket.emit('social:authenticate', auth);
    else socket.connect();
  });
}
