// Telegram's authenticated file URLs are server credentials, not avatar URLs.
// Block both current and legacy values without reading a token from the environment.
export function safeAvatarValue(value) {
  if (typeof value !== 'string' || !/api\.telegram\.org/i.test(value)) return value;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (host !== 'api.telegram.org') return value;
    const path = decodeURIComponent(url.pathname);
    if (/^\/file\/bot[^/]+\//i.test(path)) return '';
  } catch {
    // An invalid URL cannot be used as a Telegram image. Drop it rather than
    // reflect a malformed credential-bearing path in JSON.
    return '';
  }
  return value;
}

export function redactTelegramAvatarJson(_key, value) {
  return safeAvatarValue(value);
}
