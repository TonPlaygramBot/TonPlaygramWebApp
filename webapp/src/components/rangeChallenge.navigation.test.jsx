import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { post } from '../utils/api.js';
import { RangeChallenge, RangeRewardCard } from './RangeChallenge';

vi.mock('../utils/api.js', () => ({ post: vi.fn() }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const snapshot = (used = 0) => ({
  roundId: 'ticket', limit: 5, used, reward: 70, resetsAt: used ? 21601000 : null, now: 1000
});
beforeEach(() => {
  post.mockReset();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});
const render = child => act(async () => root.render(<MemoryRouter>{child}</MemoryRouter>));
function Scene({ entry }) {
  return <button onClick={() => { if (!entry.busy()) entry.record(); }}>Play {entry.remaining}</button>;
}
const button = text => [...host.querySelectorAll('button')].find(b => b.textContent.includes(text));

it('The standalone challenge card shows resumed progress and a direct, stake-free route', async () => {
  post.mockResolvedValue(snapshot(2));
  await render(<RangeRewardCard />);
  expect(host.querySelector('a').getAttribute('href')).toBe('/games/shootingrange?challenge=earn');
  expect(host.textContent).toContain('Resume · 3 left');
  expect(host.querySelectorAll('[data-used=true]')).toHaveLength(2);
  expect(post.mock.calls).toEqual([['/api/range-challenge/status', {}]]);
});

it('rechecks the server at expiry and cleans up the countdown on exit', async () => {
  vi.useFakeTimers();
  post.mockResolvedValueOnce({ ...snapshot(5), resetsAt: 3000 }).mockResolvedValueOnce(snapshot());
  await render(<RangeRewardCard />);
  expect(host.querySelector('a')).toBeNull();
  await act(async () => vi.advanceTimersByTimeAsync(2100));
  expect(host.textContent).toContain('Play 5 free shots');
  await render(null);
  expect(vi.getTimerCount()).toBe(0);
});

it('direct game links do not start an already credited or unauthenticated round', async () => {
  post.mockResolvedValueOnce({ error: 'reauthentication_required' }).mockResolvedValueOnce(snapshot(5));
  await render(<RangeChallenge Game={Scene} />);
  expect(host.textContent).toContain('Sign in');
  await act(async () => button('Check again').click());
  expect(button('Play')).toBeUndefined();
  expect(host.textContent).toContain('already collected');
  expect(host.querySelector('a').getAttribute('href')).toBe('/games/shootingrange/lobby');
});

it('locks on duplicate taps, retries the same ordinal and only confirms after server credit', async () => {
  post.mockResolvedValueOnce(snapshot(4)).mockResolvedValueOnce({ error: 'network' }).mockResolvedValueOnce(snapshot(5));
  await render(<RangeChallenge Game={Scene} />);
  await act(async () => { button('Play 1').click(); button('Play 1').click(); });
  expect(host.textContent).not.toContain('TPG collected');
  expect(post).toHaveBeenCalledTimes(2);
  await act(async () => button('Retry save').click());
  expect(post.mock.calls.slice(1)).toEqual(Array(2).fill(['/api/range-challenge/attempt', { roundId: 'ticket', attempt: 5 }]));
  expect(host.textContent).toContain('+70 TPG collected');
});

it('a stale round cannot silently use a shot from a fresh period', async () => {
  post.mockResolvedValueOnce(snapshot(1)).mockResolvedValueOnce({ error: 'range_changed' });
  await render(<RangeChallenge Game={Scene} />);
  await act(async () => button('Play 4').click());
  expect(button('Retry save')).toBeUndefined();
  expect(host.textContent).toContain('round has changed');
  expect(host.textContent).not.toContain('TPG collected');
});

it('releases the scene after credit and checks a new round without a page reload', async () => {
  vi.useFakeTimers();
  post.mockResolvedValueOnce(snapshot(4)).mockResolvedValueOnce({ ...snapshot(5), resetsAt: 3000 })
    .mockResolvedValueOnce({ ...snapshot(), roundId: 'next' });
  await render(<RangeChallenge Game={Scene} />);
  await act(async () => button('Play 1').click());
  expect(button('Play')).toBeUndefined();
  expect(host.querySelectorAll('[data-used=true]')).toHaveLength(5);
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(post).toHaveBeenCalledTimes(2);
  await act(async () => button('Check next round').click());
  expect(post).toHaveBeenLastCalledWith('/api/range-challenge/status', {});
  expect(button('Play 5')).toBeDefined();
});

it('retires an expired open round and requires server status before playing again', async () => {
  vi.useFakeTimers();
  post.mockResolvedValueOnce({ ...snapshot(1), resetsAt: 2800 }).mockResolvedValueOnce(snapshot(5));
  await render(<RangeChallenge Game={Scene} />);
  await act(async () => vi.advanceTimersByTimeAsync(2100));
  expect(button('Play')).toBeUndefined();
  expect(post).toHaveBeenCalledTimes(1);
  await act(async () => button('Check round').click());
  expect(host.textContent).toContain('already collected');
  expect(button('Play')).toBeUndefined();
});

it('keeps a pending confirmation authoritative across the deadline', async () => {
  vi.useFakeTimers();
  let resolve;
  post.mockResolvedValueOnce({ ...snapshot(4), resetsAt: 3000 })
    .mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  await render(<RangeChallenge Game={Scene} />);
  await act(async () => button('Play 1').click());
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(host.textContent).toContain('Confirming');
  await act(async () => resolve(snapshot(5)));
  expect(host.textContent).toContain('+70 TPG collected');
});
