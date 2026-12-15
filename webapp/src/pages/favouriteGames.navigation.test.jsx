import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import catalog from '../config/gamesCatalog.js';
import HomeGamesCard from '../components/HomeGamesCard.jsx';
import Games from './Games.jsx';

const player = vi.hoisted(() => ({ id: 'alpha' }));
vi.mock('../utils/telegram.js', () => ({ getPlayerId: () => player.id }));
vi.mock('../hooks/useAppDownload.js', () => ({ default: () => ({ status: 'installed' }) }));
vi.mock('../hooks/useTelegramBackButton.js', () => ({ default: () => {} }));
vi.mock('../components/LeaderboardCard.jsx', () => ({ default: () => null }));
vi.mock('../components/GameTransactionsCard.jsx', () => ({ default: () => null }));
vi.mock('../config/onlineContract.js', () => ({
  ONLINE_READINESS_BY_GAME: {},
  fetchOnlineReadinessMap: async () => null,
  getOnlineReadiness: () => ({ label: 'Beta' })
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host, navigate;
function Browser() {
  navigate = useNavigate();
  return <Routes>
    <Route path="/games" element={<Games />} />
    <Route path="/" element={<HomeGamesCard downloadStatus="installed" />} />
  </Routes>;
}
const star = name => host.querySelector(`button[aria-label="Favourite ${name}"]`);
const links = () => [...host.querySelectorAll('a[href^="/games/"]')].map(a => a.getAttribute('href'));
const visit = url => act(async () => navigate(url));
const click = el => act(() => el.click());
const filter = () => click(host.querySelector('.tpg-filters button:last-child'));

beforeEach(async () => {
  player.id = 'alpha';
  localStorage.clear();
  host = document.createElement('div');
  root = createRoot(host);
  await act(async () => root.render(<MemoryRouter initialEntries={['/games']}><Browser /></MemoryRouter>));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  localStorage.clear();
});

it('lets every catalog game be added to Home without opening it and filters the existing lobby', async () => {
  for (const game of catalog) {
    const button = star(game.name);
    expect(button.closest('a')).toBeNull();
    click(button);
    expect(button.getAttribute('aria-pressed')).toBe('true');
  }
  expect(links()).toEqual(catalog.map(g => g.route));
  await visit('/');
  expect(links()).toEqual(catalog.map(g => g.route).reverse());
  await visit('/games');
  filter();
  for (const game of catalog) click(star(game.name));
  expect(links()).toHaveLength(0);
  expect(host.textContent).toContain('Tap the star');
  await visit('/');
  expect(host.textContent).toBe('');
});

it('keeps search and favourites in sync with another tab, ignoring duplicates and retired games', async () => {
  const key = 'tpg.favouriteGames.v1.alpha';
  filter();
  function replace(value) {
    localStorage.setItem(key, value);
    act(() => window.dispatchEvent(new StorageEvent('storage', { key })));
  }
  replace('bad json');
  expect(links()).toHaveLength(0);
  replace(JSON.stringify(['tiranastreets', 'removed', 'tiranastreets', null, 'kartroyale']));
  expect(links()).toEqual(['/games/kartroyale/lobby', '/games/tiranastreets/lobby']);
  const input = host.querySelector('input[type="search"]');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'revolución');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(links()).toEqual(['/games/tiranastreets/lobby']);
  click(host.querySelector('[aria-label="Clear search"]'));
  expect(links()).toHaveLength(2);
  await visit('/');
  expect(links()).toEqual(['/games/tiranastreets/lobby', '/games/kartroyale/lobby']);
  player.id = 'bravo';
  await visit('/games');
  filter();
  expect(links()).toHaveLength(0);
});

it('keeps the lobby destination during an interrupted download and respects games outside the pack', async () => {
  click(star('Tirana 27'));
  click(star('Tirana Racing Streets'));
  vi.stubEnv('VITE_REQUIRE_GAME_PACKS', 'true');
  const show = status => act(async () => root.render(
    <MemoryRouter><HomeGamesCard downloadStatus={status} /></MemoryRouter>
  ));
  await show('partial');
  expect(links()).toEqual(['/games/tiranastreets/lobby']);
  const download = host.querySelector('li a[href$="#app-download"]');
  expect(new URL(download.href).searchParams.get('returnTo')).toBe('/games/kartroyale/lobby');
  await show('update-available');
  expect(links()).toEqual(['/games/kartroyale/lobby', '/games/tiranastreets/lobby']);
});

it('preserves a shortcut between pages if device storage is full', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  click(star('Tirana 27'));
  expect(host.textContent).toContain('session only');
  await visit('/');
  expect(links()).toEqual(['/games/tiranastreets/lobby']);
  vi.restoreAllMocks();
  await visit('/games');
  click(star('Tirana 27'));
  expect(host.textContent).not.toContain('session only');
});
