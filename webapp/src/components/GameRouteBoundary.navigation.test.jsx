import { act, lazy, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import gamesCatalog from '../config/gamesCatalog.js';
import GameRouteBoundary, { MissingPage } from './GameRouteBoundary.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, navigate;
beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement('div');
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function View({ children }) {
  navigate = useNavigate();
  return <GameRouteBoundary>{children}</GameRouteBoundary>;
}

function open(path, children) {
  return act(async () => {
    root.render(<MemoryRouter initialEntries={[path]}><View>{children}</View></MemoryRouter>);
  });
}

function pendingGame() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  const Game = lazy(() => promise);
  return { element: <Game />, resolve, reject };
}

it('identifies each catalog game during both lobby and game loading', async () => {
  const pending = pendingGame();
  await open('/games', pending.element);
  expect(host.querySelector('a').getAttribute('href')).toBe('/');
  for (const game of gamesCatalog) {
    for (const route of [game.route, '/games/' + game.slug + '?match=123']) {
      await act(async () => navigate(route));
      expect(host.querySelector('h1').textContent).toBe(game.name);
      expect(host.querySelector('a').getAttribute('href')).toBe('/games');
      expect(host.querySelector('[role="status"]')).toBeTruthy();
    }
  }
});

it('keeps slow games loading, reacts to connection changes and clears timers on success', async () => {
  const pending = pendingGame();
  await open('/games/tiranastreets?mode=revolucion', pending.element);
  expect(host.querySelector('button')).toBeNull();
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  act(() => window.dispatchEvent(new Event('offline')));
  expect(host.textContent).toContain('offline');
  act(() => vi.advanceTimersByTime(8000));
  expect(host.querySelector('button').textContent).toBe('Reload page');
  online.mockReturnValue(true);
  act(() => window.dispatchEvent(new Event('online')));
  expect(host.textContent).toContain('Still loading');
  await act(async () => pending.resolve({ default: () => <span>Ready</span> }));
  expect(host.textContent).toBe('Ready');
  expect(vi.getTimerCount()).toBe(0);
});

it('lets players leave a pending game, even if the import later resolves', async () => {
  const pending = pendingGame();
  await open('/games/kartroyale', (
    <Routes>
      <Route path="/games/kartroyale" element={pending.element} />
      <Route path="/games" element={<p>Game list</p>} />
    </Routes>
  ));
  await act(async () => host.querySelector('a').click());
  expect(vi.getTimerCount()).toBe(0);
  await act(async () => pending.resolve({ default: () => <span>Too late</span> }));
  expect(host.textContent).toBe('Game list');
});

it('contains a rejected import and can navigate to a healthy lobby for the same game', async () => {
  const pending = pendingGame();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await open('/games/tennisroyal?match=123', (
    <Routes>
      <Route path="/games/tennisroyal" element={pending.element} />
      <Route path="/games/tennisroyal/lobby" element={<p>Tennis lobby</p>} />
    </Routes>
  ));
  await act(async () => pending.reject(new Error('chunk 404')));
  expect(host.querySelector('[role="alert"]')).toBeTruthy();
  expect(host.textContent).not.toContain('chunk 404');
  expect(host.querySelector('button').textContent).toBe('Reload page');
  await act(async () => navigate('/games/tennisroyal/lobby'));
  expect(host.textContent).toBe('Tennis lobby');
});

it('preserves live game state on query changes and leaves unrelated pages alone', async () => {
  function Session() {
    const [score, setScore] = useState(0);
    return <button onClick={() => setScore(score + 1)}>{score}</button>;
  }
  await open('/games/kartroyale', (
    <Routes>
      <Route path="/games/kartroyale" element={<Session />} />
      <Route path="/wallet" element={<p>Wallet</p>} />
    </Routes>
  ));
  await act(async () => host.querySelector('button').click());
  await act(async () => navigate('?lap=2', { replace: true }));
  expect(host.textContent).toBe('1');
  await act(async () => navigate('/wallet'));
  expect(host.textContent).toBe('Wallet');
});

it('lets an offline or failed app page return Home without reloading the session', async () => {
  const pending = pendingGame();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await open('/wallet?private=secret', (
    <Routes>
      <Route path="/wallet" element={pending.element} />
      <Route path="/" element={<p>Home ready</p>} />
    </Routes>
  ));
  expect(host.textContent).toContain('Loading TonPlayGram');
  act(() => vi.advanceTimersByTime(8000));
  expect(host.textContent).toContain('Still loading');
  await act(async () => pending.reject(new Error('internal error')));
  expect(host.querySelector('[role="alert"]')).toBeTruthy();
  expect(host.textContent).not.toMatch(/secret|internal error/);
  expect(host.querySelector('a').getAttribute('href')).toBe('/');
  await act(async () => host.querySelector('a').click());
  expect(host.textContent).toBe('Home ready');
});

it('offers reload instead of an ineffective same-page link if Home fails', async () => {
  const pending = pendingGame();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await open('/', pending.element);
  await act(async () => pending.reject(new Error('chunk failed')));
  expect(host.querySelector('a')).toBeNull();
  expect(host.querySelector('button').textContent).toBe('Reload page');
});

it('sends stale game links to the lobby and other missing links Home', async () => {
  await open('/games/removed/play', <Routes><Route path="*" element={<MissingPage />} /></Routes>);
  expect(host.querySelector('a').getAttribute('href')).toBe('/games');
  await act(async () => navigate('/bad-address'));
  expect(host.querySelector('a').getAttribute('href')).toBe('/');
});
