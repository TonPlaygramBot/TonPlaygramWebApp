import { afterEach, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { canonicalAppRedirect } from './canonicalAppRedirect.js';

const production = 'https://tonplaygram-bot.onrender.com';
const game = '/games/tiranastreets?mode=ai&activity=street-career#garage';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it.each(['capacitor://tonplaygram-bot.onrender.com', 'https://native.example'])(
  'keeps the bundled game open on native origin %s',
  origin => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    expect(canonicalAppRedirect(origin + game, production)).toBeNull();
  }
);

it('keeps the browser game link intact when switching to the wallet origin', () => {
  expect(canonicalAppRedirect('http://tonplaygram.com' + game, production)).toBe(production + game);
});

it('keeps API calls on HTTPS when the local iOS shell has no API override', async () => {
  vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
  vi.stubGlobal('window', { Capacitor, location: new URL('capacitor://tonplaygram-bot.onrender.com' + game) });
  vi.stubEnv('VITE_API_BASE_URL', '');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { API_BASE_URL } = await import('./api.js');
  expect(API_BASE_URL).toBe(production);
});

it.each([production, 'http://localhost:5173', 'http://127.0.0.1:5173', 'capacitor://tonplaygram-bot.onrender.com'])(
  'avoids a reload on %s even before the native bridge is detected',
  origin => {
    expect(canonicalAppRedirect(origin + game, production)).toBeNull();
  }
);
