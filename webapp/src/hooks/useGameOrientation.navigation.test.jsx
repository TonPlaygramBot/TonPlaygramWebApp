import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import useGameOrientation from './useGameOrientation.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, lock, unlock;
function Game({ mode }) {
  useGameOrientation(mode);
  return null;
}
beforeEach(() => {
  root = createRoot(document.createElement('div'));
  lock = vi.fn().mockResolvedValue(undefined);
  unlock = vi.fn();
  vi.stubGlobal('screen', { orientation: { lock, unlock } });
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});
const show = mode => act(async () => root.render(mode ? <Game mode={mode} /> : null));

it('releases the screen on navigation and leaves the same game locked across renders', async () => {
  await show('landscape');
  await show('landscape');
  expect(lock).toHaveBeenCalledOnce();
  expect(lock).toHaveBeenCalledWith('landscape');
  await show('portrait');
  expect(unlock).toHaveBeenCalledOnce();
  expect(lock).toHaveBeenLastCalledWith('portrait');
  await show(null);
  expect(unlock).toHaveBeenCalledTimes(2);
});

it('does not release another active game if the previous lock resolves late', async () => {
  let complete;
  lock.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
  await show('landscape');
  await show('portrait');
  await act(async () => complete());
  expect(unlock).not.toHaveBeenCalled();
  await show(null);
  expect(unlock).toHaveBeenCalledOnce();
});

it('releases a late grant if the player returned to the lobby', async () => {
  let complete;
  lock.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
  await show('portrait');
  await show(null);
  await act(async () => complete());
  expect(unlock).toHaveBeenCalledOnce();
});

it('tolerates rejected, throwing and unsupported WebView APIs', async () => {
  lock.mockRejectedValueOnce(new Error('fullscreen required'))
    .mockImplementationOnce(() => { throw new Error('unsupported'); });
  await show('portrait');
  await show('landscape');
  window.screen.orientation = undefined;
  await show('portrait');
  await show(null);
  expect(unlock).not.toHaveBeenCalled();
});
