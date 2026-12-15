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
    <Route path="/games/:slug/lobby" element={<p>Lobby</p>} />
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

function search(text) {
  const input = host.querySelector('input[type="search"]');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
function chooseType(type) {
  const select = host.querySelector('select[aria-label="Game type"]');
  act(() => {
    select.value = type;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

it('exposes every game in exactly one type and combines type, search and favourites', () => {
  const seen = [];
  for (const type of ['Board', 'Cards', 'City', 'Sports']) {
    chooseType(type);
    expect(links().length).toBeGreaterThan(0);
    seen.push(...links());
  }
  expect(seen.sort()).toEqual(catalog.map(game => game.route).sort());
  search('bilardo');
  expect(links()).toEqual(['/games/poolroyale/lobby', '/games/snookerroyale/lobby']);
  click(star('Snooker Royal'));
  filter();
  expect(links()).toEqual(['/games/snookerroyale/lobby']);
  chooseType('Board');
  expect(links()).toHaveLength(0);
  click([...host.querySelectorAll('button')].find(b => b.textContent === 'Show all games'));
  expect(links()).toHaveLength(catalog.length);
  expect(star('Snooker Royal').getAttribute('aria-pressed')).toBe('true');
});

it('finds the catalogue by type, common spelling and Albanian searches', () => {
  for (const [query, slug] of [
    ['ping pong','tabletennisroyal'],['tenis fushe','tennisroyal'],['gara','kartroyale'],
    ['rruget e tiranes','tiranastreets'],['hold em','texasholdem'],['dominoes','domino-royal'],
    ['8 ball','poolroyale'],['snuker','snookerroyale'],['hokej','airhockey'],
    ['snakes and ladders','snake'],['murlani','murlanroyale'],['shah','chessbattleroyal'],
    ['damë','checkersbattleroyal'],['kater ne rresht','fourinrowroyale'],['mos u nxeh','ludobattleroyal']
  ]) {
    search(query);
    expect(links(), query).toEqual(['/games/' + slug + '/lobby']);
  }
});

it('restores the chosen game and filters on Back and starts fresh on a new visit', async () => {
  chooseType('City');
  search('tirana');
  click(star('Tirana 27'));
  filter();
  const scroll = vi.fn();
  const original = HTMLElement.prototype.scrollIntoView;
  HTMLElement.prototype.scrollIntoView = scroll;
  try {
    click(host.querySelector('a[data-game="tiranastreets"]'));
    await visit(-1);
    expect(links()).toEqual(['/games/tiranastreets/lobby']);
    expect(host.querySelector('select').value).toBe('City');
    expect(host.querySelector('input').value).toBe('tirana');
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
    await visit('/');
    await visit('/games');
    expect(links()).toHaveLength(catalog.length);
  } finally {
    if (original) HTMLElement.prototype.scrollIntoView = original;
    else delete HTMLElement.prototype.scrollIntoView;
  }
});

it('never restores a previous profile’s search when returning to the same entry', async () => {
  search('murlani');
  click(host.querySelector('a[data-game="murlanroyale"]'));
  player.id = 'bravo';
  await visit(-1);
  expect(host.querySelector('input').value).toBe('');
  expect(links()).toHaveLength(catalog.length);
});
