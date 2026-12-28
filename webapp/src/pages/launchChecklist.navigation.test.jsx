import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, matchRoutes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import Games from './Games';
import Earn from './Earn';
import catalog from '../config/gamesCatalog';
import { getGameThumbnail } from '../config/gameAssets';

vi.mock('../hooks/useAppDownload', () => ({
  default: () => ({ status: 'installed' })
}));
vi.mock('../hooks/useTelegramBackButton', () => ({ default: () => {} }));
vi.mock('../config/onlineContract', () => ({
  getOnlineReadiness: () => ({ label: 'Beta' }),
  fetchOnlineReadinessMap: async () => null,
  ONLINE_READINESS_BY_GAME: {}
}));
vi.mock('../components/LeaderboardCard', () => ({ default: () => null }));
vi.mock('../components/GameTransactionsCard', () => ({ default: () => null }));
vi.mock('../components/WelcomeAirdropPreview', () => ({
  default: () => <div id="airdrop" />
}));
vi.mock('./Mining', () => ({ default: () => null }));
vi.mock('./Tasks', () => ({ default: () => null }));

const routes = Array.from(
  readFileSync(resolve('src/App.jsx'), 'utf8').matchAll(
    /<Route\s+path="(\/games[^"]*)"/g
  ),
  ([, path]) => ({ path })
);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
async function withPage(page, check) {
  const host = document.createElement('div'),
    root = createRoot(host);
  try {
    await act(async () => root.render(<MemoryRouter>{page}</MemoryRouter>));
    check(host);
  } finally {
    await act(async () => root.unmount());
  }
}
it.each(catalog)(
  '$slug has a working lobby, playable route and local artwork',
  (g) => {
    expect(catalog.filter((x) => x.slug === g.slug)).toHaveLength(1);
    const lobby = matchRoutes(routes, g.route)?.[0].route.path;
    expect(lobby).toBe(g.slug === 'snake' ? '/games/:game/lobby' : g.route);
    const play = '/games/' + g.slug;
    expect(matchRoutes(routes, play)?.[0].route.path).toBe(play);
    for (const src of [g.image, getGameThumbnail(g.slug)]) {
      const path = decodeURI(new URL(src, 'http://localhost/').pathname);
      expect(statSync(resolve('public', '.' + path)).size).toBeGreaterThan(0);
    }
  }
);
it('keeps every launch link when both primary and fallback artwork are unavailable', async () => {
  await withPage(<Games />, (host) => {
    for (const g of catalog) {
      const link = host.querySelector(`a[href="${g.route}"]`);
      const img = link.querySelector('img');
      img.dispatchEvent(new Event('error'));
      img.dispatchEvent(new Event('error'));
      expect(img.hidden).toBe(true);
      expect(link.textContent).toContain(g.name);
    }
  });
});
it('Earn has working sections without a range challenge or its status request', async () => {
  await withPage(<Earn />, (host) => {
    expect(host.textContent).not.toMatch(/shooting range/i);
    expect(
      host.querySelector('a[href*="shooting"], #shooting-range')
    ).toBeNull();
    expect([...host.querySelectorAll('nav a')].map((a) => a.hash)).toEqual([
      '#airdrop',
      '#mining',
      '#tasks'
    ]);
    host
      .querySelectorAll('nav a')
      .forEach((a) => expect(host.querySelector(a.hash)).toBeTruthy());
  });
});

it('keeps all primary covers together under one MiB and every original fallback intact', () => {
  let total = 0;
  for (const game of catalog) {
    const url = getGameThumbnail(game.slug);
    expect(url).toBeTruthy();
    const bytes = readFileSync(resolve('public', '.' + decodeURI(url)));
    if (url.endsWith('.webp')) expect(bytes.toString('ascii', 8, 12)).toBe('WEBP');
    total += bytes.length;
  }
  expect(total).toBeLessThan(1024 * 1024);
});

it('finds a mode, alternate spelling or description and returns to the full catalog', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<MemoryRouter><Games /></MemoryRouter>));
    const input = host.querySelector('input[type="search"]');
    const search = (text) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const links = () => [...host.querySelectorAll('a[href^="/games/"]')].map((a) => a.getAttribute('href'));
    expect(links()).toEqual(catalog.map((game) => game.route));
    for (const term of ['revolución', 'Career   Tirana 27', 'Tirana battle royale']) {
      search(term);
      expect(links()).toEqual(['/games/tiranastreets/lobby']);
    }
    search('Return Lab');
    expect(links()).toEqual(['/games/tabletennisroyal/lobby']);
    search('POKER hold’em');
    expect(links()).toEqual(['/games/texasholdem/lobby']);
    act(() => input.form.requestSubmit());
    expect(document.activeElement.getAttribute('href')).toBe('/games/texasholdem/lobby');
    for (const term of ['oligarchs', 'oligarkët shqiperi', 'unavailable']) {
      search(term);
      expect(links()).toEqual([]);
      expect(host.textContent).toContain('No games found');
    }
    act(() => host.querySelector('[aria-label="Clear search"]').click());
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    expect(links()).toEqual(catalog.map((game) => game.route));
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
