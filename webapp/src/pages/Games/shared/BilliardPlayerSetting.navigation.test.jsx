import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { isFreeBilliardTable, useBilliardPlayers } from './BilliardPlayerSetting.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const host = document.createElement('div');
const fast = { deviceMemory: 8, hardwareConcurrency: 8 };
let root;
function Table({ game, search, eligible }) {
  const { enabled, detailedOpponent, button } = useBilliardPlayers(search, isFreeBilliardTable(search, eligible), game);
  return <div data-enabled={enabled.current} data-opponent={detailedOpponent.current}>{button}</div>;
}
function open(device, search = '?mode=ai', game = 'pool', eligible = true) {
  vi.stubGlobal('navigator', device);
  act(() => root?.unmount());
  root = createRoot(host);
  act(() => root.render(<Table game={game} search={search} eligible={eligible}/>));
  return host.firstElementChild.dataset.enabled === 'true';
}
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

it('enables both free tables on strong hardware and keeps a light default for WebViews and slow connections', () => {
  for (const game of ['pool', 'snooker']) {
    expect(open(fast, '', game)).toBe(true);
    for (const device of [{}, { ...fast, deviceMemory: 4 }, { ...fast, hardwareConcurrency: 4 },
      { ...fast, connection: { saveData: true } }, { ...fast, connection: { effectiveType: '3g' } }]) {
      expect(open(device, '?mode=ai', game)).toBe(false);
    }
  }
});
it('cannot override paid, online, training or competition exclusions', () => {
  for (const query of ['mode=online','mode=training','amount=0','stake=12','competition=1','career=1','tournament=1']) {
    expect(open(fast, '?' + query + '&humans=1')).toBe(false);
    expect(host.firstElementChild.dataset.opponent).toBe('false');
    expect(host.querySelector('button')).toBeNull();
  }
  expect(open(fast, '?humans=1','snooker',false)).toBe(false);
});
it('uses the extra opponent budget only for a manually enabled free table', () => {
  for (const game of ['pool', 'snooker']) {
    expect(open(fast, '', game)).toBe(true);
    expect(host.firstElementChild.dataset.opponent).toBe('false');
    expect(open(fast, '?humans=1', game)).toBe(true);
    expect(host.firstElementChild.dataset.opponent).toBe('true');
    act(() => host.querySelector('button').click());
    expect(host.firstElementChild.dataset.opponent).toBe('false');
    act(() => host.querySelector('button').click());
    expect(open(fast, '', game)).toBe(true);
    expect(host.firstElementChild.dataset.opponent).toBe('true');
  }
});
it('remembers the manual switch separately, ignoring temporary URL overrides on subsequent visits', () => {
  expect(open(fast)).toBe(true);
  act(() => host.querySelector('button').click());
  expect(host.firstElementChild.dataset.enabled).toBe('false');
  expect(open(fast, '?humans=1')).toBe(true);
  expect(open(fast)).toBe(false);
  expect(open(fast, '?humans=0','snooker')).toBe(false);
  expect(open(fast, '', 'snooker')).toBe(true);
});
it('keeps a usable toggle if local storage is unavailable', () => {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('denied'); });
  expect(open({})).toBe(false);
  act(() => host.querySelector('button').click());
  expect(host.firstElementChild.dataset.enabled).toBe('true');
});
