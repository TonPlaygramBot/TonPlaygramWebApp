import { Capacitor } from '@capacitor/core';

// TonConnect needs a consistent web origin. Native shells load bundled files,
// and replacing a capacitor:// URL with itself would loop before the first paint.
export function canonicalAppRedirect(href, canonicalOrigin) {
  if (Capacitor.isNativePlatform()) return null;
  try {
    const current = new URL(href);
    const target = new URL(canonicalOrigin);
    if (
      !['http:', 'https:'].includes(current.protocol) ||
      !['http:', 'https:'].includes(target.protocol) ||
      current.hostname === 'localhost' ||
      current.hostname === '127.0.0.1' ||
      current.origin === target.origin
    ) return null;
    return target.origin + current.pathname + current.search + current.hash;
  } catch {
    return null;
  }
}
