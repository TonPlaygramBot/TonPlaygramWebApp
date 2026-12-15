import { fetchTelegramInfo } from "./api.js";

// Capacitor may hydrate initDataUnsafe from an old deep link or Preferences.
// Keep the shim for Back/navigation, but never select an account from its hints.
export function isUnsignedNativeTelegram() {
  if (typeof window === 'undefined' || window.Telegram?.WebApp?.initData) return false;
  return Boolean(window.__TONPLAYGRAM_BRIDGE__ || window.Capacitor?.isNativePlatform?.());
}

export function isTelegramWebView() {
  if (typeof window === 'undefined' || isUnsignedNativeTelegram()) return false;

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (ua.includes('Telegram')) return true;

  // Telegram adds launch parameters before its JavaScript SDK is necessarily
  // available. Detect those parameters so a cold Mini App does not briefly
  // create a guest/browser account while waiting for initDataUnsafe.
  const launchParams = `${window.location?.search || ''}${window.location?.hash || ''}`;
  if (/(?:^|[?#&])tgWebApp(?:Data|Version|Platform|ThemeParams)=/.test(launchParams)) {
    return true;
  }

  const tg = window.Telegram?.WebApp;
  if (!tg) return false;

  return Boolean(
    (typeof tg.initData === 'string' && tg.initData.length > 0) ||
      tg.initDataUnsafe?.user?.id ||
      (typeof tg.platform === 'string' && tg.platform !== '' && tg.platform !== 'unknown')
  );
}

function parseTelegramId(value) {
  if (value == null) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function getRuntimeTelegramId() {
  if (typeof window === 'undefined' || isUnsignedNativeTelegram()) return null;
  const tgId = window?.Telegram?.WebApp?.initDataUnsafe?.user?.id;
  const telegramId = parseTelegramId(tgId);
  if (telegramId != null) return telegramId;

  const params = new URLSearchParams(window.location.search);
  const urlId = params.get('tg') || params.get('telegramId');
  if (!urlId) return null;
  return parseTelegramId(urlId);
}

export function getTelegramId() {
  if (typeof window !== 'undefined') {
    const telegramId = getRuntimeTelegramId();
    if (telegramId != null) {
      localStorage.setItem('telegramId', telegramId);
      return telegramId;
    }
    // Important identity isolation:
    // when running outside Telegram (for example Google login in a browser),
    // we must not reuse stale telegramId values from previous sessions.
    const canUseStoredTelegramId = isTelegramWebView();
    if (canUseStoredTelegramId) {
      const stored = localStorage.getItem('telegramId');
      if (stored) {
        const parsed = parseTelegramId(stored);
        if (parsed != null) return parsed;
        localStorage.removeItem('telegramId');
      }
    }
  }
  return null;
}

function generateAccountId() {
  if (typeof window === 'undefined') return null;
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  const random = Math.random().toString(36).slice(2, 11);
  const timestamp = Date.now().toString(36);
  return `tpc-${timestamp}-${random}`;
}

function accountIdMapStorageKey(telegramId) {
  return `accountId:tg:${telegramId}`;
}

function accountIdGoogleStorageKey(googleId) {
  return `accountId:google:${googleId}`;
}

function getGoogleIdFromStorage(storage) {
  try {
    const direct = storage?.getItem('googleId');
    if (direct) return String(direct);
    const rawProfile = storage?.getItem('googleProfile');
    if (!rawProfile) return '';
    const parsed = JSON.parse(rawProfile);
    return parsed?.id ? String(parsed.id) : '';
  } catch {
    return '';
  }
}

function hasAnyScopedAccountIds(storage) {
  try {
    const len = Number(storage?.length) || 0;
    for (let i = 0; i < len; i += 1) {
      const key = storage.key(i);
      if (
        typeof key === 'string' &&
        (key.startsWith('accountId:tg:') || key.startsWith('accountId:google:'))
      ) {
        return true;
      }
    }
  } catch {
    // ignore storage iteration failures
  }
  return false;
}

export function getPlayerId() {
  if (typeof window === 'undefined') return null;
  const globalId = localStorage.getItem('accountId');
  const googleId = getGoogleIdFromStorage(localStorage);
  const runtimeTelegramId = getRuntimeTelegramId();
  const cachedTelegramId = parseTelegramId(localStorage.getItem('telegramId'));
  const telegramId = runtimeTelegramId ?? (isTelegramWebView() ? cachedTelegramId : null);

  if (telegramId != null) {
    const perTelegramKey = accountIdMapStorageKey(telegramId);
    let telegramScopedId = localStorage.getItem(perTelegramKey);

    // Backward compatibility:
    // if this Telegram user already had a single legacy accountId stored, bind it
    // once to the first per-user key instead of generating a new id. Never copy
    // the mutable global alias over a different Telegram user's scoped key: two
    // accounts sharing a WebView/storage would otherwise occupy the same lobby
    // seat and could never match each other.
    if (!telegramScopedId && globalId && !hasAnyScopedAccountIds(localStorage)) {
      telegramScopedId = globalId;
      localStorage.setItem(perTelegramKey, telegramScopedId);
    }

    if (!telegramScopedId) {
      telegramScopedId = generateAccountId();
      if (telegramScopedId) localStorage.setItem(perTelegramKey, telegramScopedId);
    }

    if (telegramScopedId) {
      localStorage.setItem('accountId', telegramScopedId);
      return telegramScopedId;
    }
  }

  if (googleId) {
    const perGoogleKey = accountIdGoogleStorageKey(googleId);
    let googleScopedId = localStorage.getItem(perGoogleKey);
    const native = isUnsignedNativeTelegram();
    const owner = localStorage.getItem('accountOwnerKey');
    const sameOwner = owner === `google:${googleId}`;
    const legacy = !googleScopedId && !hasAnyScopedAccountIds(localStorage) &&
      (!native || (!owner && !cachedTelegramId));
    if (globalId && ((native && sameOwner) || legacy)) {
      googleScopedId = globalId;
      localStorage.setItem(perGoogleKey, googleScopedId);
    }
    if (!googleScopedId) {
      googleScopedId = generateAccountId();
      if (googleScopedId) localStorage.setItem(perGoogleKey, googleScopedId);
    }
    if (googleScopedId) {
      localStorage.setItem('accountId', googleScopedId);
      return googleScopedId;
    }
  }

  if (globalId) return globalId;
  const id = generateAccountId();
  if (id) localStorage.setItem('accountId', id);
  return id;
}

export async function ensureAccountId() {
  if (typeof window === 'undefined') return null;
  return getPlayerId();
}

export function getTpcAccountId() {
  if (typeof window === 'undefined') return null;
  if (isUnsignedNativeTelegram() && getGoogleIdFromStorage(localStorage)) return getPlayerId();
  return localStorage.getItem('accountId') || getPlayerId();
}

export function getTelegramUsername() {
  if (isUnsignedNativeTelegram()) return '';
  if (typeof window !== 'undefined') {
    const name = window?.Telegram?.WebApp?.initDataUnsafe?.user?.username;
    if (name) return name;
    const stored = localStorage.getItem('telegramUsername');
    if (stored) return stored;
  }
  return '';
}

export function getTelegramFirstName() {
  if (isUnsignedNativeTelegram()) return '';
  if (typeof window !== 'undefined') {
    const first = window?.Telegram?.WebApp?.initDataUnsafe?.user?.first_name;
    if (first) return first;
    const stored = localStorage.getItem('telegramFirstName');
    if (stored) return stored;
  }
  return '';
}

export function getTelegramLastName() {
  if (isUnsignedNativeTelegram()) return '';
  if (typeof window !== 'undefined') {
    const last = window?.Telegram?.WebApp?.initDataUnsafe?.user?.last_name;
    if (last) return last;
    const stored = localStorage.getItem('telegramLastName');
    if (stored) return stored;
  }
  return '';
}

export function getTelegramUserData() {
  if (isUnsignedNativeTelegram()) return null;
  if (typeof window !== 'undefined') {
    const user = window?.Telegram?.WebApp?.initDataUnsafe?.user;
    if (user) return user;
    const stored = localStorage.getItem('telegramUserData');
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function getTelegramPhotoUrl() {
  if (isUnsignedNativeTelegram()) return '';
  if (typeof window !== 'undefined') {
    const photo = window?.Telegram?.WebApp?.initDataUnsafe?.user?.photo_url;
    if (photo) {
      localStorage.setItem('telegramPhotoUrl', photo);
      return photo;
    }
    const stored = localStorage.getItem('telegramPhotoUrl');
    if (stored) return stored;
    const id = getTelegramId();
    if (id) {
      fetchTelegramInfo(id)
        .then((info) => {
          if (info?.photoUrl) {
            localStorage.setItem('telegramPhotoUrl', info.photoUrl);
            window.dispatchEvent(new Event('profilePhotoUpdated'));
          }
        })
        .catch(() => {});
    }
  }
  return '';
}

export function parseTelegramPostLink(link) {
  const m = link.match(/TonPlaygram\/(?:([0-9]+)\/)?([0-9]+)/);
  return {
    threadId: m && m[1] ? Number(m[1]) : undefined,
    messageId: m && m[2] ? Number(m[2]) : undefined,
  };
}

export function clearTelegramCache() {
  if (typeof window === 'undefined') return;
  try {
    [
      'telegramId',
      'telegramUsername',
      'telegramFirstName',
      'telegramLastName',
      'telegramUserData',
      'telegramPhotoUrl'
    ].forEach((key) => localStorage.removeItem(key));
  } catch {
    // ignore
  }
}
