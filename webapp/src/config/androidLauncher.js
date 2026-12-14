// Only build-time settings can advertise a release. Never accept a URL from
// the query string, Telegram start parameters or a saved browser preference.
export function androidLauncher(rawUrl, rawSha) {
  const sha256 = String(rawSha || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(sha256)) return null;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.hash ||
        url.search || !/\.apk$/i.test(url.pathname)) return null;
    return { href: url.href, sha256 };
  } catch {
    return null;
  }
}
