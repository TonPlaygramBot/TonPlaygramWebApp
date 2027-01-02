import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import AndroidGameplayNavigation from './AndroidGameplayNavigation.jsx';

const state = vi.hoisted(() => ({
  syncRoute: vi.fn().mockResolvedValue(undefined),
  native: true,
  platform: 'android',
  available: true
}));
vi.mock('@capacitor/core', () => ({
  registerPlugin: () => ({ syncRoute: state.syncRoute }),
  Capacitor: {
    isNativePlatform: () => state.native,
    getPlatform: () => state.platform,
    isPluginAvailable: () => state.available
  }
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, nav;
beforeEach(() => {
  root = createRoot(document.createElement('div'));
  state.syncRoute.mockClear();
  state.native = true;
  state.platform = 'android';
  state.available = true;
});
afterEach(() => { if (root) act(() => root.unmount()); });

function setup(path) {
  function Nav() {
    nav = useNavigate();
    return null;
  }
  act(() => root.render(<MemoryRouter initialEntries={[path]}>
    <AndroidGameplayNavigation /><Nav />
  </MemoryRouter>));
}

it('reports the path, not account query parameters, and restores on mid-app navigation', () => {
  setup('/games/poolroyale?fixture=local#example');
  expect(state.syncRoute).toHaveBeenLastCalledWith({ pathname: '/games/poolroyale' });
  act(() => nav('/games/poolroyale?fixture=next'));
  expect(state.syncRoute).toHaveBeenCalledTimes(1);
  act(() => nav('/games/poolroyale/lobby'));
  expect(state.syncRoute).toHaveBeenLastCalledWith({ pathname: '/games/poolroyale/lobby' });
  act(() => root.unmount());
  root = null;
  expect(state.syncRoute).toHaveBeenLastCalledWith({});
});

it.each(['web', 'ios', 'old-android'])('does not call the native hook on %s', (kind) => {
  state.native = kind !== 'web';
  state.platform = kind === 'ios' ? 'ios' : kind === 'web' ? 'web' : 'android';
  state.available = kind !== 'old-android';
  setup('/games/poolroyale');
  expect(state.syncRoute).not.toHaveBeenCalled();
});
