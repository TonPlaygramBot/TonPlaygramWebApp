import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';

const { native } = vi.hoisted(() => ({ native: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: native } }));

async function catalog(flag, isNative = false) {
  vi.resetModules();
  vi.stubEnv('VITE_ENABLE_ARENA_JACKPOT', flag);
  native.mockReturnValue(isNative);
  const settings = await import('./arenaJackpotRelease.js');
  const { default: all, inviteGamesCatalog } = await import('./gamesCatalog.js');
  return { ...settings, all, inviteGamesCatalog };
}

afterEach(() => vi.unstubAllEnvs());

it('keeps the same 15 original games without the explicit web flag', async () => {
  for (const value of ['', 'false', '1']) {
    const result = await catalog(value);
    expect(result.ARENA_JACKPOT_ENABLED).toBe(false);
    expect(result.all).toHaveLength(15);
    expect(result.all.some(game => game.slug === 'arena-jackpot')).toBe(false);
  }
});

it('appends one web Arcade card without modifying existing cards or invitations', async () => {
  const before = await catalog('');
  const after = await catalog('true');
  expect(after.ARENA_JACKPOT_ENABLED).toBe(true);
  expect(after.all).toHaveLength(16);
  expect(after.all.slice(0, 15)).toEqual(before.all);
  expect(after.inviteGamesCatalog).toEqual(before.inviteGamesCatalog);
  expect(after.all[15]).toMatchObject({
    slug: after.ARENA_JACKPOT_SLUG, route: after.ARENA_JACKPOT_PATH, category: 'Arcade',
    multiplayer: false, offlinePack: false, badge: 'Single Player'
  });
  const image = readFileSync(process.cwd() + '/public' + after.all[15].image, 'utf8');
  expect(image).toContain('<svg');
  expect(after.all[15].description).toContain('no monetary value');
  expect(after.all.some(game => ['bowling-royale', 'rooftop-royale'].includes(game.slug))).toBe(false);
});

it('keeps Capacitor native untouched even when the flag is set', async () => {
  const result = await catalog('true', true);
  expect(result.ARENA_JACKPOT_ENABLED).toBe(false);
  expect(result.all).toHaveLength(15);
});
