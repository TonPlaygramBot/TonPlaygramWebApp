import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import catalog from '../config/gamesCatalog.js';
import { completePoolFrame, createPoolCompetition, poolCompetitionKey, poolFrameId, savePoolCompetition } from '../games/pool/competition.js';
import AthleteCard from './AthleteCard.jsx';
import { athleteActivity, rematchInvitation } from './athleteProfile.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const first = 'tpg.favouriteGames.v1.player-one';
const other = 'tpg.favouriteGames.v1.player-two';
const bySlug = slug => catalog.find(game => game.slug === slug);
const favourites = ['kartroyale', 'poolroyale', 'tiranastreets', 'snake'].map(bySlug);
let root, host, onPlay, share, writeText;
function render(scope = first, games = favourites, path = '/games') {
  return act(async () => root.render(
    <StrictMode><MemoryRouter key={path} initialEntries={[path]}>
      <AthleteCard favourites={games} scope={scope} onPlay={onPlay} />
    </MemoryRouter></StrictMode>
  ));
}
const button = text => [...host.querySelectorAll('button')].find(el => el.textContent === text);
const click = el => act(async () => el.click());

beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  onPlay = vi.fn();
  share = vi.fn().mockResolvedValue(undefined);
  writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { share, clipboard: { writeText } });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('shows three distinct favourites, validated profile records and earned badges', async () => {
  localStorage.setItem('tpg.quickPractice.v1.' + first, 'finished');
  localStorage.setItem('tirana-streets:street-career:v1:account:player-one', JSON.stringify({
    version: 1, completed: ['first-shift'], best: { 'first-shift': 21.53, unused: 1 },
    records: { 'first-shift': { grade: 'gold' } }
  }));
  let event = createPoolCompetition({ players: 8 });
  while (event.status === 'active') {
    event = completePoolFrame(event, poolFrameId(event), { frameOver: true, winner: 'A' });
  }
  expect(savePoolCompetition(poolCompetitionKey('player-one'), event)).toBe(true);
  await render(first, [favourites[0], { slug: 'removed' }, ...favourites]);
  expect(host.querySelectorAll('ol li')).toHaveLength(3);
  expect(host.textContent).not.toContain('Snake & Ladder');
  expect(host.textContent).toContain('21.53 s');
  expect(host.textContent).toContain('City gold');
  expect(host.textContent).toContain('Pool champion');
  expect(host.textContent).toContain('Practice finisher');
  expect(athleteActivity(first).views).toBe(1);
  await click(button('Pool Royale'));
  expect(onPlay).toHaveBeenCalledWith('poolroyale');
  await click(button('Preview card to share'));
  const text = host.querySelector('textarea').value;
  expect(document.activeElement).toBe(host.querySelector('textarea'));
  expect(text).toContain('Pool champion');
  expect(text).not.toMatch(/player-one|account|balance|token|opens|accepted/i);
  expect(share).not.toHaveBeenCalled();
  expect(writeText).not.toHaveBeenCalled();
  await click(button('Share'));
  expect(share).toHaveBeenCalledWith({ text });
  await render(other, []);
  expect(host.querySelector('textarea')).toBeNull();
  expect(host.textContent).not.toMatch(/21.53|Pool champion|City gold|Practice finisher/);
  expect(button('Preview card to share')).toBeUndefined();
});

it('opens a lobby only on acceptance and counts the same invitation once per recipient', async () => {
  await render(first, favourites, '/games?tg=secret&table=private');
  await click(button('Rematch'));
  expect(onPlay).not.toHaveBeenCalled();
  expect(share).not.toHaveBeenCalled();
  await click(button('Copy'));
  const text = writeText.mock.calls[0][0];
  expect(text).not.toMatch(/player-one|secret|private|Pool Royale|tg=/);
  const url = new URL(text.split('\n').at(-1));
  expect(url.pathname).toBe('/games');
  expect(rematchInvitation(url.search).game.slug).toBe('kartroyale');
  const path = url.pathname + url.search;
  await render(other, [], path);
  expect(athleteActivity(other).accepted).toBe(0);
  expect(onPlay).not.toHaveBeenCalled();
  await click(button('Accept and open lobby'));
  expect(onPlay).toHaveBeenCalledWith('kartroyale');
  expect(host.textContent).toContain('1 invite accepted');
  expect(athleteActivity(other).accepted).toBe(1);
  await click(button('Reopen lobby'));
  expect(athleteActivity(other).accepted).toBe(1);
  expect(athleteActivity(first).accepted).toBe(0);
});

it('rejects unknown and solo invitations and keeps a manual copy option if storage is restricted', async () => {
  const challenge = 'a'.repeat(32);
  for (const slug of ['removed', 'tiranastreets', 'https://example.test/']) {
    expect(rematchInvitation('?rematch=' + slug + '&challenge=' + challenge)).toBeNull();
  }
  expect(rematchInvitation('?rematch=snake&challenge=bad')).toBeNull();
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('quota'); });
  writeText.mockRejectedValueOnce(Error('denied'));
  await render('tpg.favouriteGames.v1.restricted', [bySlug('tiranastreets')]);
  expect(button('Rematch')).toBeUndefined();
  await click(button('Preview card to share'));
  await click(button('Copy'));
  expect(host.querySelector('[role="status"]').textContent).toContain('manually');
  expect(host.querySelector('textarea').value).toContain('Tirana 27');
  expect(share).not.toHaveBeenCalled();
});
