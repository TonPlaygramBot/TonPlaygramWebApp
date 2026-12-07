// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import GameLiveAvatarOverlay from './GameLiveAvatarOverlay.jsx';

const fake = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn(), active: false }));
vi.mock('../hooks/useLiveVideoChat.js', () => ({ default: ({ enabled }) => {
  fake.active = enabled;
  return { startLiveChat: fake.start, stopLiveChat: fake.stop, localStream: null, mediaState: {microphone: true, camera: true}, remotePeers: [], error: null };
} }));

let node, root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  fake.start.mockClear(); fake.stop.mockClear(); fake.active = false;
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 20, top: 130, width: 48, height: 48, bottom: 178, right: 68,
  });
  node = document.createElement('div');
  document.body.append(node);
  root = createRoot(node);
});
afterEach(async () => {
  await act(async () => root.unmount());
  node.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const paint = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 80)); });
let mounts = 0;
function Board({ ready }) {
  React.useEffect(() => { mounts += 1; }, []);
  return <div data-testid="board"><img alt="You" data-fourinrow-live-avatar={ready ? 'self' : undefined} /></div>;
}
async function render(ready, route = '/games/fourinrowroyale?mode=online&tableId=safe-table&accountId=alice') {
  await act(async () => root.render(
    <MemoryRouter initialEntries={[route]}>
      <GameLiveAvatarOverlay gameSlug="fourinrowroyale" onlineOnly><Board ready={ready} /></GameLiveAvatarOverlay>
    </MemoryRouter>
  ));
  await paint();
}
const button = () => node.querySelector('button[aria-label="Turn on live avatar video"]');
it('ends a call when its match anchor is revoked and never auto-resumes', async () => {
  mounts = 0;
  await render(true);
  expect(button()).not.toBeNull();
  const board = node.querySelector('[data-testid="board"]');
  await act(async () => button().click());
  expect(fake.start).toHaveBeenCalledTimes(1);
  expect(fake.active).toBe(true);
  fake.stop.mockClear();

  await render(false);
  expect(fake.active).toBe(false);
  expect(fake.stop).toHaveBeenCalled();
  expect(button()).toBeNull();
  expect(node.querySelector('[data-testid="board"]')).toBe(board);
  expect(mounts).toBe(1);

  await render(true);
  expect(button()).not.toBeNull();
  expect(fake.start).toHaveBeenCalledTimes(1);
});
it('never presents a call control in offline AI', async () => {
  await render(true, '/games/fourinrowroyale?mode=ai');
  expect(button()).toBeNull();
  expect(fake.start).not.toHaveBeenCalled();
});
