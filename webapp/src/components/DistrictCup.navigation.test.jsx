import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { get, post } from '../utils/api.js';
import DistrictCup from './DistrictCup.jsx';

vi.mock('../utils/api.js', () => ({ get: vi.fn(), post: vi.fn() }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const status = {
  calendar: { open: true, week: '2026-03-28', next: '2026-04-04', season: '2026' },
  districts: [{ name: 'Pazari i Ri', points: 1 }, { name: 'Bllok', points: 0 }],
  previousTeams: 4, returningTeams: 1, teamPoints: 0
};
const team = { code: '9876543210abcdef', district: 'Bllok', badge: false };
const round = { game: 'domino-royal', prompt: 'Pick a tile', options: ['2 | 3', '0 | 5', '6 | 6'], choice: null };
let host, root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.resetAllMocks();
});

async function render(data) {
  get.mockResolvedValue(data);
  await act(async () => root.render(<DistrictCup />));
}
const button = text => [...host.querySelectorAll('button')].find(node => node.textContent.includes(text));

it('shows three challenges with venues and no start action while signed out or closed', async () => {
  await render({ error: 'reauthentication_required' });
  expect(host.textContent).toContain('Sign in');
  expect(host.textContent).toContain('Pazari i Ri');
  expect(host.textContent).toContain('Bllok');
  expect(button('Start free')).toBeUndefined();
  get.mockResolvedValue({ ...status, team, calendar: { ...status.calendar, open: false } });
  await act(async () => host.querySelector('[aria-label="Refresh Cup"]').click());
  expect(host.textContent).toContain('Next Cup');
  expect(button('Start free')).toBeUndefined();
  expect(post).not.toHaveBeenCalled();
});

it('sends only a choice and server ticket, locks the receipt and shows server-awarded badges', async () => {
  await render(status);
  expect(host.textContent).toContain('1 of 4 teams');
  post.mockResolvedValueOnce({ ...status, team });
  await act(async () => button('Create · Bllok').click());
  expect(post).toHaveBeenCalledWith('/api/district-cup/join', { district: 'Bllok' });
  const board = { ticket: 'test-ticket', games: [round] };
  post.mockResolvedValueOnce({ ...status, team, board });
  await act(async () => button('Start free').click());
  expect(host.textContent).not.toContain('District Cup badge');
  post.mockResolvedValueOnce({ ...status, team: { ...team, badge: true }, teamPoints: 1,
    board: { ...board, games: [{ ...round, choice: 1, correct: 1 }] } });
  await act(async () => button('0 | 5').click());
  expect(post).toHaveBeenLastCalledWith('/api/district-cup/answer', {
    game: 'domino-royal', choice: 1, ticket: 'test-ticket'
  });
  expect(button('6 | 6').disabled).toBe(true);
  expect(host.textContent).toContain('2026 District Cup badge');
  expect(host.textContent).toContain('+1 point');
});
