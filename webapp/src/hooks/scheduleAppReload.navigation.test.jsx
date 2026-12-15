import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, test, expect, vi } from 'vitest';
import catalog from '../config/gamesCatalog.js';
import { createAppReloadScheduler, requestWorkerReload, isGameSessionPath } from './scheduleAppReload.js';
import useAppUpdate from './useAppUpdate.js';

const state = vi.hoisted(() => ({ downloading: false }));
vi.mock('../pwa/gamePackManager.js', () => ({
  GAME_PACK_CHANGE_EVENT: 'pack-change',
  isGamePackDownloadActive: id => id === 'tonplaygram-app' && state.downloading
}));
vi.mock('../config/buildInfo.js', () => ({ APP_BUILD: 'build-a' }));
vi.mock('../utils/api.js', () => ({ API_BASE_URL: '' }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const go = path => {
  history.replaceState({}, '', path);
  window.dispatchEvent(new Event('tonplaygram-game-activity'));
};
const updatePack = active => {
  state.downloading = active;
  window.dispatchEvent(new Event('pack-change'));
};
let reload, updating, scheduler, root;

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  localStorage.clear();
  go('/');
  state.downloading = false;
  reload = vi.fn();
  updating = vi.fn();
});
function listen() {
  scheduler = createAppReloadScheduler({ onReload: reload, onUpdating: updating });
}
afterEach(() => {
  if (root) act(() => root.unmount());
  root = undefined;
  scheduler?.dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test('protects every catalog launch including Racing inside its lobby and nested games', () => {
  for (const game of catalog) {
    expect(isGameSessionPath(game.route)).toBe(true);
    expect(isGameSessionPath(game.route.replace(/\/lobby$/, ''))).toBe(true);
  }
  for (const path of ['/games/snake/mp', '/games/tiranastreets/career', '/Games/KartRoyale/Lobby/']) {
    expect(isGameSessionPath(path)).toBe(true);
  }
  for (const path of ['/games/', '/games', '/games/transactions', '/games/tennisroyal/results/', '/']) {
    expect(isGameSessionPath(path)).toBe(false);
  }
});

test('a second tab opening Home cannot interrupt a match or block this tab after exit', () => {
  go('/games/tiranastreets?mode=revolucion');
  listen();
  localStorage.setItem('tonplaygram-game-active', 'false');
  scheduler.request();
  vi.advanceTimersByTime(5000);
  expect(reload).not.toHaveBeenCalled();
  localStorage.setItem('tonplaygram-game-active', 'true');
  go('/games');
  vi.advanceTimersByTime(750);
  expect(reload).toHaveBeenCalledTimes(1);
});

test('coalesces early worker and build signals, including when storage is disabled', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw Error('blocked'); });
  go('/games/kartroyale/lobby');
  requestWorkerReload();
  listen();
  scheduler.request();
  updatePack(true);
  go('/');
  vi.advanceTimersByTime(1000);
  expect(reload).not.toHaveBeenCalled();
  updatePack(false);
  requestWorkerReload();
  vi.advanceTimersByTime(749);
  expect(reload).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(reload).toHaveBeenCalledTimes(1);
});

test('entering a game during the animation immediately hides it and cancels the timer', () => {
  listen();
  scheduler.request();
  expect(updating).toHaveBeenLastCalledWith(true);
  vi.advanceTimersByTime(710);
  go('/games/murlanroyale');
  expect(updating).toHaveBeenLastCalledWith(false);
  vi.advanceTimersByTime(5000);
  expect(reload).not.toHaveBeenCalled();
  go('/');
  scheduler.dispose();
  updatePack(false);
  vi.advanceTimersByTime(1000);
  expect(reload).not.toHaveBeenCalled();
});

test('rechecks the URL even before the router effect and honours the full download', () => {
  listen();
  scheduler.request();
  history.pushState({}, '', '/games/snake');
  vi.advanceTimersByTime(1000);
  expect(reload).not.toHaveBeenCalled();
  go('/');
  updatePack(true);
  vi.advanceTimersByTime(1000);
  expect(reload).not.toHaveBeenCalled();
  updatePack(false);
  vi.advanceTimersByTime(750);
  expect(reload).toHaveBeenCalledTimes(1);
});

function Status() {
  const { isUpdating } = useAppUpdate();
  return isUpdating ? 'Updating' : 'Playing';
}
test('a pending version stays private to this tab and can be withdrawn before game exit', async () => {
  const host = document.createElement('div');
  root = createRoot(host);
  go('/games/tennisroyal');
  localStorage.setItem('tonplaygram-app-build', 'build-b');
  const version = build => ({ ok:true, json: async () => ({build}) });
  const fetchVersion = vi.fn().mockResolvedValueOnce(version('build-b')).mockResolvedValue(version('build-a'));
  vi.stubGlobal('fetch', fetchVersion);
  await act(async () => root.render(<Status />));
  expect(host.textContent).toBe('Playing');
  expect(sessionStorage.getItem('tonplaygram-app-build')).toBeNull();
  act(() => go('/games'));
  expect(host.textContent).toBe('Updating');
  await act(async () => window.dispatchEvent(new Event('focus')));
  expect(host.textContent).toBe('Playing');
  vi.advanceTimersByTime(0); // Drain the React act microtask before counting live timers.
  expect(vi.getTimerCount()).toBe(1);
});

test('focus bursts share a version request and leaving the page aborts it', async () => {
  root = createRoot(document.createElement('div'));
  const fetchVersion = vi.fn(() => new Promise((_, reject) => {
    const signal = fetchVersion.mock.calls[0][1].signal;
    signal.addEventListener('abort', () => reject(Error('stopped')));
  }));
  vi.stubGlobal('fetch', fetchVersion);
  await act(async () => root.render(<Status />));
  window.dispatchEvent(new Event('focus'));
  window.dispatchEvent(new Event('focus'));
  expect(fetchVersion).toHaveBeenCalledTimes(1);
  await act(async () => root.unmount());
  root = undefined;
  expect(fetchVersion.mock.calls[0][1].signal.aborted).toBe(true);
  vi.advanceTimersByTime(0); // Drain the React act microtask before counting live timers.
  expect(vi.getTimerCount()).toBe(0);
});

test('an attempted refresh is remembered on this history entry if the tab ran out of storage', async () => {
  const host = document.createElement('div');
  root = createRoot(host);
  history.replaceState({ idx: 7, 'tonplaygram-app-build': 'build-b' }, '');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ build: 'build-b' }) }));
  await act(async () => root.render(<Status />));
  expect(host.textContent).toBe('Playing');
  expect(history.state.idx).toBe(7);
});

test('cancels an unsafe auto refresh if the browser cannot remember the attempt anywhere', async () => {
  const host = document.createElement('div');
  root = createRoot(host);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('quota'); });
  vi.spyOn(history, 'replaceState').mockImplementation(() => { throw Error('blocked'); });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ build: 'build-b' }) }));
  await act(async () => root.render(<Status />));
  expect(host.textContent).toBe('Updating');
  act(() => vi.advanceTimersByTime(750));
  expect(history.replaceState).toHaveBeenCalledWith({ 'tonplaygram-app-build': 'build-b' }, '');
  expect(host.textContent).toBe('Playing');
});
