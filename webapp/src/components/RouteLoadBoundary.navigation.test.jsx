import React, { Suspense, act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import RouteLoadBoundary from './RouteLoadBoundary.jsx';

let host;
let root;
const nativeActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  globalThis.IS_REACT_ACT_ENVIRONMENT = nativeActEnvironment;
});

it.each([
  'Failed to fetch dynamically imported module: /assets/old-game.js',
  'Unable to preload CSS for /assets/old-game.css'
])('recovers from a lazy route dependency failure: %s', async (message) => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const onReload = vi.fn();
  const FailedGame = React.lazy(() => Promise.reject(new TypeError(message)));
  await act(async () => root.render(
    <MemoryRouter initialEntries={['/games/demo']}>
      <RouteLoadBoundary onReload={onReload}>
        <Suspense fallback="Loading">
          <Routes>
            <Route path="/games/demo" element={<FailedGame />} />
            <Route path="/games" element={<h1>Game list</h1>} />
          </Routes>
        </Suspense>
      </RouteLoadBoundary>
    </MemoryRouter>
  ));
  expect(host.querySelector('[role="alert"]').textContent).toContain('could not load');
  expect(host.textContent).toContain('A required file could not load.');
  expect(host.textContent).not.toContain('/assets/old-game.');
  expect(onReload).not.toHaveBeenCalled();
  await act(() => host.querySelector('button').click());
  expect(onReload).toHaveBeenCalledTimes(1);
  await act(() => host.querySelector('a[href="/games"]').click());
  expect(host.textContent).toBe('Game list');
  expect(onReload).toHaveBeenCalledTimes(1);
});
