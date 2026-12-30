import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CareerGameVisit } from './CareerGameVisit.jsx';
import { VenuePanel } from './VenuePanel';
import { CITY_VENUES } from './venues.mjs';
import TexasHoldem from '../../../../pages/Games/TexasHoldem.jsx';
import KartRoyale from '../../../../pages/Games/KartRoyale.jsx';
import useOnlineRoomSync from '../../../../hooks/useOnlineRoomSync.js';
import useAppDownload from '../../../../hooks/useAppDownload.js';

vi.mock('../../../../hooks/useAppDownload.js', () => ({ default: vi.fn() }));
vi.mock('../../../../hooks/useOnlineRoomSync.js', () => ({ default: vi.fn() }));
vi.mock('../../../../utils/telegram.js', () => ({ getTelegramFirstName: () => 'Guest' }));
vi.mock('../../../../pages/Games/TexasHoldemArena.jsx', () => ({
  default: ({ search }) => <output>{search}</output>
}));
vi.mock('../../../../pages/Games/KartRoyaleMatchmaking.jsx', () => ({ default: () => null }));
vi.mock('../../../kartroyale/KartRoyale', () => ({
  default: ({ exitLabel, onExit }) => <button onClick={onExit}>{exitLabel || 'Games'}</button>
}));

let host, root, go, location, save, close;
const city = '/games/tiranastreets?mode=ai&activity=street-career';
function Page({ venue, onlySlug }) {
  location = useLocation();
  go = useNavigate();
  if (location.pathname === '/games/tiranastreets') {
    return <VenuePanel venue={venue} onlySlug={onlySlug} onClose={close} onLaunch={save} />;
  }
  if (location.pathname === '/games/texasholdem') return <TexasHoldem />;
  if (location.pathname === '/games/kartroyale/lobby') return <KartRoyale />;
  return null;
}
function open(id, entry = city, onlySlug) {
  const venue = CITY_VENUES.find(v => v.id === id);
  act(() => root.render(
    <MemoryRouter initialEntries={[entry]} future={{v7_startTransition:true, v7_relativeSplatPath:true}}>
      <CareerGameVisit><Page venue={venue} onlySlug={onlySlug} /></CareerGameVisit>
    </MemoryRouter>
  ));
}
const click = selector => act(() => host.querySelector(selector).click());
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  save = vi.fn(() => true);
  close = vi.fn();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  sessionStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('blocks departure on a failed save and keeps the city available', () => {
  open('blloku');
  save.mockReturnValue(false);
  click('.tsc-venue-game');
  expect(save).toHaveBeenCalledWith('poolroyale', 'blloku');
  expect(location.pathname).toBe('/games/tiranastreets');
  expect(host.querySelector('[role=alert]')).toBeTruthy();
  click('button:last-child');
  expect(close).toHaveBeenCalledOnce();
});

it.each(['blloku', 'ali'])('returns to the exact hall at %s after play and a hard lobby reload', id => {
  open(id);
  click('.tsc-venue-game');
  expect(location.pathname).toBe('/games/poolroyale/lobby');
  expect(host.querySelector('a').getAttribute('href')).toBe(city + '&returnVenue=' + id + '&returnGame=poolroyale');
  act(() => go('/games/poolroyale?mode=ai'));
  expect(host.querySelector('a')).toBeNull();
  act(() => root.unmount());
  root = createRoot(host);
  open(id, '/games/poolroyale/lobby?winner=1');
  click('a');
  expect(location.pathname + location.search).toBe(city + '&returnVenue=' + id + '&returnGame=poolroyale');
  expect(save).toHaveBeenCalledOnce();
  expect(sessionStorage.length).toBe(0);
});

it('a station in a mixed hall offers only the selected game and returns to its own entrance', () => {
  open('skenderbej', city, 'ludobattleroyal');
  expect(host.querySelectorAll('.tsc-venue-game')).toHaveLength(1);
  click('.tsc-venue-game');
  expect(save).toHaveBeenCalledWith('ludobattleroyal', 'skenderbej');
  expect(location.pathname).toBe('/games/ludobattleroyal/lobby');
  click('a');
  expect(location.pathname + location.search).toBe(city + '&returnVenue=skenderbej&returnGame=ludobattleroyal');
});

it('rejects unavailable stations and invalid game/venue combinations', () => {
  open('ali', city, 'texasholdem');
  expect(host.querySelector('.tsc-venue-game')).toBeNull();
  expect(save).not.toHaveBeenCalled();
  act(() => go('/games/snake/lobby', { state: { careerGame: 'snake', careerVenue: 'ali' } }));
  expect(host.querySelector('a')).toBeNull();
  expect(sessionStorage.length).toBe(0);
});

it('social invitations without a specific hall keep the home club return path', () => {
  open('ali');
  act(() => go('/games/snake/lobby', { state: { careerGame: 'snake' } }));
  click('a');
  expect(location.pathname + location.search).toBe(city + '&returnVenue=piramida&returnGame=snake');
});

it('forgets the visit when leaving for Games and ignores other titles', () => {
  open('blloku');
  click('.tsc-venue-game');
  act(() => go('/games'));
  act(() => go('/games/poolroyale/lobby'));
  expect(host.querySelector('a')).toBeNull();
  act(() => go('/games/snake/lobby', { state: { careerGame: 'poolroyale' } }));
  expect(host.querySelector('a')).toBeNull();
});

it('respects the Native Lite installation requirement and preserves the return trip', () => {
  vi.stubEnv('VITE_REQUIRE_GAME_PACKS', 'true');
  useAppDownload.mockReturnValue({ loading: false, status: 'unavailable' });
  open('lapraka', city, 'poolroyale');
  click('.tsc-venue-game');
  expect(location.hash).toBe('#app-download');
  const destination = new URLSearchParams(location.search).get('returnTo');
  expect(destination).toBe('/games/poolroyale/lobby');
  act(() => go(destination));
  click('a');
  expect(location.pathname + location.search).toBe(city + '&returnVenue=lapraka&returnGame=poolroyale');
});

it.each(['astir','mother','skenderbej'])('returns from the %s garage without overlaying the race', id => {
  vi.stubEnv('VITE_REQUIRE_GAME_PACKS', 'true');
  useAppDownload.mockReturnValue({ loading: false, status: 'installed' });
  open(id, city, 'kartroyale');
  click('.tsc-venue-game');
  expect(host.querySelector('a')).toBeNull();
  expect(host.querySelector('button').textContent).toBe('Back to Tirana 27');
  click('button');
  expect(location.pathname + location.search).toBe(city + '&returnVenue=' + id + '&returnGame=kartroyale');
});

it.each(['sauk','lounge'])('keeps %s poker local with virtual points and leaves standard poker untouched', id => {
  open(id, city, 'texasholdem');
  expect(host.textContent).toContain('virtual points only');
  click('.tsc-venue-game');
  expect(location.pathname).toBe('/games/texasholdem');
  const local = '?mode=local&practice=career&players=2&token=PTS';
  expect(host.querySelector('output').textContent).toBe(local);
  const online = '?mode=online&tableId=123&amount=700&token=TPG';
  act(() => go('/games/texasholdem' + online + '&practice=career'));
  expect(useOnlineRoomSync).toHaveBeenLastCalledWith(local, 'Poker Player');
  expect(host.querySelector('output').textContent).toBe(local);
  click('a');
  expect(location.pathname + location.search).toBe(city + '&returnVenue=' + id + '&returnGame=texasholdem');
  act(() => go('/games/texasholdem' + online));
  expect(host.querySelector('a')).toBeNull();
  expect(useOnlineRoomSync).toHaveBeenLastCalledWith(online, 'Poker Player');
  expect(host.querySelector('output').textContent).toBe(online);
});

it.each([
  ['park-248993659', 'murlanroyale'], ['park-657646043', 'domino-royal'],
  ['rinia', 'murlanroyale'], ['rinia', 'domino-royal'],
  ['west', 'tennisroyal'], ['liqeni-clay', 'tennisroyal'],
  ['piramida', 'poolroyale'], ['piramida', 'tabletennisroyal'],
  ['piramida', 'snake'], ['piramida', 'ludobattleroyal'],
  ['shkoze', 'snookerroyale']
])('visits %s and returns from %s to the saved station', (id, slug) => {
  open(id, city, slug);
  click('.tsc-venue-game');
  expect(save).toHaveBeenCalledWith(slug, id);
  expect(location.pathname).toBe('/games/' + slug + '/lobby');
  click('a');
  expect(location.search).toBe('?mode=ai&activity=street-career&returnVenue=' + id + '&returnGame=' + slug);
});
