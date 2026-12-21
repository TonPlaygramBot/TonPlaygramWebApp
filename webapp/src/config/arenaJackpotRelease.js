import { Capacitor } from '@capacitor/core';

// Compile-time opt-in. Earn and route must share the same flag; no query
// parameter, localStorage setting or URL can publish a draft game.
export const ARENA_JACKPOT_ENABLED = import.meta.env?.VITE_ENABLE_ARENA_JACKPOT === 'true'
  && !Capacitor.isNativePlatform();
export const ARENA_JACKPOT_SLUG = 'arena-jackpot';
export const ARENA_JACKPOT_PATH = '/earn/' + ARENA_JACKPOT_SLUG;
