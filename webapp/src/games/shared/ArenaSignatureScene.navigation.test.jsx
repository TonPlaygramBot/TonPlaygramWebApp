// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ArenaSignatureScene from './ArenaSignatureScene.jsx';

const mock = vi.hoisted(() => ({fetch:vi.fn(), legacy:vi.fn()}));
vi.mock('../../utils/arenaSignatureStore.js', () => ({
  getArenaSignatureSelection: mock.fetch,
  prefersLegacyArenaFurniture: mock.legacy
}));
vi.mock('./arenaSignatureCollection.js', () => ({
  getArenaSignatureSet: id => ({ id })
}));

const free = 'arena-signature-midnight';
const premium = 'arena-signature-cognac';
const result = (accountId, selectedSetId=premium) => ({
  accountId, selectedSetId, ownedSetIds:[free,premium], selectionMode:'signature'
});
const child = set => <output data-testid="active-furniture">{set?.id ?? 'legacy'}</output>;
const read = () => 'a';
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let mounted = null;
function render(element) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted = { unmount() { act(() => root.unmount()); container.remove(); mounted = null; } };
  act(() => root.render(element));
  return mounted;
}
const furniture = () => document.querySelector('[data-testid=active-furniture]')?.textContent;

beforeEach(() => {
  mock.fetch.mockReset();
  mock.legacy.mockReset().mockReturnValue(false);
});
afterEach(() => { mounted?.unmount(); vi.useRealTimers(); });

describe('arena launch cosmetics', () => {
  it('opens instantly as guest or explicit compatible styles without Store', () => {
    const a=render(<ArenaSignatureScene readAccountId={() => 'guest'}>{child}</ArenaSignatureScene>);
    expect(furniture()).toBe(free);
    a.unmount();
    mock.legacy.mockReturnValue(true);
    render(<ArenaSignatureScene readAccountId={read}>{child}</ArenaSignatureScene>);
    expect(furniture()).toBe('legacy');
    expect(mock.fetch).not.toHaveBeenCalled();
  });

  it('checks a new selection once per launch and does not swap during a game', async () => {
    mock.fetch.mockResolvedValue(result('a'));
    const first=render(<ArenaSignatureScene readAccountId={read}>{child}</ArenaSignatureScene>);
    await act(async()=>{});
    expect(furniture()).toBe(premium);
    mock.fetch.mockResolvedValue(result('a',free));
    window.dispatchEvent(new CustomEvent('arenaSignatureSelectionChange'));
    expect(furniture()).toBe(premium);
    expect(mock.fetch).toHaveBeenCalledTimes(1);
    first.unmount();
    render(<ArenaSignatureScene readAccountId={read}>{child}</ArenaSignatureScene>);
    await act(async()=>{});
    expect(furniture()).toBe(free);
  });

  it('resolves an unavailable Store to owned legacy styles within the startup cap', async () => {
    vi.useFakeTimers();
    let resolve;
    mock.fetch.mockReturnValue(new Promise(done=>{resolve=done;}));
    render(<ArenaSignatureScene readAccountId={read}>{child}</ArenaSignatureScene>);
    expect(document.querySelector('[role=status]').textContent).toMatch(/Loading arena/);
    await act(async()=>{await vi.advanceTimersByTimeAsync(1100);});
    expect(furniture()).toBe('legacy');
    await act(async()=>{resolve(result('a'));});
    expect(furniture()).toBe('legacy');
  });

  it('rejects an in-flight old account selection after a login change', async () => {
    let account='a';
    let resolve;
    mock.fetch.mockReturnValue(new Promise(done=>{resolve=done;}));
    render(<ArenaSignatureScene readAccountId={() => account}>{child}</ArenaSignatureScene>);
    await act(async()=>{});
    account='b';
    await act(async()=>{resolve(result('a'));});
    expect(furniture()).toBe(free);
  });
});
