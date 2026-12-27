// Match the configured iOS shell and legacy local origins exactly. CORS
// permission does not authenticate a device or an account.
export const nativeAppOrigins = new Set([
  'capacitor://tonplaygram-bot.onrender.com',
  'capacitor://localhost',
  'ionic://localhost',
  'http://localhost'
]);

export function isAllowedApiOrigin(origin, allowedOrigins = [], production = false) {
  if (!origin) return true;
  if (nativeAppOrigins.has(origin) || allowedOrigins.includes(origin)) return true;
  if (production) return false;

  try {
    const { hostname } = new URL(origin);
    return hostname === 'localhost' || hostname === '127.0.0.1';
  } catch {
    return false;
  }
}
