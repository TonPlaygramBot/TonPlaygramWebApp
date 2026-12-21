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

it('enables the Earn route without adding a Games card or invitation', async () => {
  const before = await catalog('');
  const after = await catalog('true');
  expect(after.ARENA_JACKPOT_ENABLED).toBe(true);
  expect(after.ARENA_JACKPOT_PATH).toBe('/earn/arena-jackpot');
  expect(after.all).toEqual(before.all);
  expect(after.inviteGamesCatalog).toEqual(before.inviteGamesCatalog);
  const earn = readFileSync(new URL('../pages/Earn.jsx', import.meta.url), 'utf8');
  expect(earn).toContain('ARENA_JACKPOT_ENABLED && (');
  expect(earn).toContain('to={ARENA_JACKPOT_PATH}');
  expect(earn).toContain('No TPG, cash prizes, purchases or wagers');
});

it('keeps Capacitor native untouched even when the flag is set', async () => {
  const result = await catalog('true', true);
  expect(result.ARENA_JACKPOT_ENABLED).toBe(false);
  expect(result.all).toHaveLength(15);
});
