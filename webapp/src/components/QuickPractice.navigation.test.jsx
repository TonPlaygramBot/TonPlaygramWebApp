import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import useQuickPractice, { practiceTotals } from '../hooks/useQuickPractice.js';
import QuickPractice from './QuickPractice.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});
function Match({ started, finished }) {
  const { pathname } = useLocation();
  const ask = useQuickPractice(true, started, finished);
  return <p>{pathname} {ask && 'Account'}</p>;
}
function render({ appReady = false, packRequired = false, scope = 'first', started = false, finished = false } = {}) {
  act(() => root.render(
    <MemoryRouter initialEntries={['/games']}>
      <Routes>
        <Route path="/games" element={<QuickPractice {...{ appReady, packRequired, scope }} />} />
        <Route path="/games/:game" element={<Match {...{ started, finished }} />} />
      </Routes>
    </MemoryRouter>
  ));
}
const actions = () => [...host.querySelectorAll('a')].map(node => node.getAttribute('href'));
it('includes the board fallback and starts a free AI match without account or notification requests', () => {
  const requestPermission = vi.fn();
  vi.stubGlobal('Notification', { requestPermission });
  render();
  expect(actions()).toEqual(['/games/fourinrowroyale?mode=ai&practice=quick']);
  expect(host.textContent).toContain('Luaj tani');
  act(() => host.querySelector('a').click());
  expect(host.textContent).toContain('/games/fourinrowroyale');
  expect(host.textContent).not.toContain('Account');
  expect(practiceTotals()).toEqual({ started: 0, finished: 0 });
  render({ started: true });
  expect(practiceTotals()).toEqual({ started: 1, finished: 0 });
  render({ started: true, finished: true });
  expect(host.textContent).toContain('Account');
  render({ started: true });
  render({ started: true, finished: true });
  expect(practiceTotals()).toEqual({ started: 1, finished: 1 });
  expect(requestPermission).not.toHaveBeenCalled();
});
it('keeps locked and offline launches out of the list', () => {
  render({ packRequired: true });
  expect(actions()).toEqual(['/#app-download']);
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  act(() => window.dispatchEvent(new Event('offline')));
  render();
  expect(actions()).toEqual([]);
  render({ appReady: true });
  expect(actions()).toEqual(['/games/fourinrowroyale?mode=ai&practice=quick']);
});
it('requires a usable WebGL2 context before offering Backgammon and releases the probe', () => {
  vi.stubGlobal('ResizeObserver', class {});
  vi.stubGlobal('matchMedia', vi.fn());
  vi.stubGlobal('WebGL2RenderingContext', class {});
  const loseContext = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    isContextLost: () => false, getExtension: () => ({ loseContext })
  });
  render();
  expect(actions()).toContain('/games/backgammon?mode=ai&practice=quick');
  expect(loseContext).toHaveBeenCalledOnce();
  expect(localStorage.length).toBe(0);
});
