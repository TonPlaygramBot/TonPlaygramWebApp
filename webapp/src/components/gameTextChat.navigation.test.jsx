import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import BottomLeftIcons from './BottomLeftIcons';
import { SeatedGameActions } from './SeatedGameHud';
import { AirHockeyControls } from './airHockey/AirHockeyControls';
import DominoRoyalArena from '../pages/Games/DominoRoyalArena';
import { APP_BUILD } from '../config/buildInfo.js';
import { DOMINO_ROYAL_MARKUP } from '../pages/Games/dominoRoyalTemplate';

vi.mock('../utils/socket.js', () => ({ socket: {} }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
const render = (child) => act(async () => root.render(child));
const buttons = () => [...host.querySelectorAll('button')];
const named = (label) => buttons().find((button) => button.textContent.includes(label));
const noChat = () => expect(buttons().some((button) => /chat/i.test(button.textContent + (button.ariaLabel || '')))).toBe(false);

it('ignores legacy chat props without removing the gift, information, or mute actions', async () => {
  const onGift = vi.fn(), onChat = vi.fn(), onInfo = vi.fn();
  await render(<BottomLeftIcons onGift={onGift} onInfo={onInfo} onChat={onChat} order={['chat', 'gift', 'info', 'mute']} />);
  noChat();
  await act(async () => { named('Gift').click(); named('Info').click(); });
  expect(onGift).toHaveBeenCalledOnce();
  expect(onInfo).toHaveBeenCalledOnce();
  expect(onChat).not.toHaveBeenCalled();
  expect(buttons().some((button) => /game audio/.test(button.ariaLabel))).toBe(true);
});

it('keeps playable gift and camera actions in Seated games and Air Hockey', async () => {
  const onGift = vi.fn(), onCamera = vi.fn();
  await render(<SeatedGameActions overhead={false} onCamera={onCamera} onGift={onGift} />);
  noChat();
  await act(async () => { named('Gift').click(); named('2D').click(); });
  expect(onGift).toHaveBeenCalledOnce();
  expect(onCamera).toHaveBeenCalledOnce();
  await render(<AirHockeyControls topView={false} muted={false} settingsOpen={false} lift={1} minLift={0} maxLift={2}
      onView={onCamera} onGift={onGift} onLift={vi.fn()} onMute={vi.fn()} onSettings={vi.fn()} />);
  noChat();
  await act(async () => { named('Gift').click(); named('Top view').click(); });
  expect(onGift).toHaveBeenCalledTimes(2);
  expect(onCamera).toHaveBeenCalledTimes(2);
});

it('does not render chat in Domino legacy markup and retains gifts', () => {
  const template = document.createElement('template');
  template.innerHTML = DOMINO_ROYAL_MARKUP;
  expect(template.content.querySelector('[data-action="chat"], #chatModal')).toBeNull();
  expect(template.content.querySelector('[data-action="gift"]')).not.toBeNull();
  expect(template.content.querySelector('#giftModal #giftSend')).not.toBeNull();
});


it('mounts the current Domino arena with its gift modal and the build-pinned script', async () => {
  const stop = vi.fn();
  const startDominoRoyal = vi.fn(() => stop);
  const loadRuntime = vi.fn(async () => ({ startDominoRoyal }));
  await render(<DominoRoyalArena loadRuntime={loadRuntime} />);
  noChat();
  expect(host.querySelector('[data-action="gift"]')).not.toBeNull();
  expect(host.querySelector('#giftModal #giftSend')).not.toBeNull();
  expect(loadRuntime).toHaveBeenCalledOnce();
  const url = new URL(loadRuntime.mock.calls[0][0], document.baseURI);
  expect(url.pathname).toBe('/domino-royal-game.js');
  expect(url.searchParams.get('v')).toBe(APP_BUILD);
  expect(startDominoRoyal).toHaveBeenCalledOnce();
  expect(document.head.querySelector('#domino-royal-inline-style')).not.toBeNull();
  await render(<canvas />);
  expect(stop).toHaveBeenCalledWith('react-unmount');
  expect(window.__DOMINO_ROYAL_SOCKET__).toBeUndefined();
  expect(document.head.querySelector('#domino-royal-inline-style')).toBeNull();
});

it('does not start a late Domino import or leak its global CSS into the next game', async () => {
  let resolveImport;
  const pending = new Promise(resolve => { resolveImport = resolve; });
  const startDominoRoyal = vi.fn();
  await render(<DominoRoyalArena loadRuntime={() => pending} />);
  await render(<canvas />);
  await act(async () => resolveImport({ startDominoRoyal }));
  expect(startDominoRoyal).not.toHaveBeenCalled();
  expect(document.head.querySelector('#domino-royal-inline-style')).toBeNull();
});

it('makes a Domino load error visible and preserves a stylesheet it did not create', async () => {
  const css = document.createElement('style');
  css.id = 'domino-royal-inline-style';
  document.head.append(css);
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const failure = new Error('module offline');
    const onLobby = vi.fn();
    await render(<DominoRoyalArena onLobby={onLobby} loadRuntime={() => Promise.reject(failure)} />);
    expect(error).toHaveBeenCalledWith('Domino Royal could not start', failure);
    expect(host.querySelector('[role="alert"]').textContent).toContain('could not start');
    named('Lobby').click();
    expect(onLobby).toHaveBeenCalledOnce();
    await render(null);
    expect(document.getElementById(css.id)).toBe(css);
  } finally {
    css.remove();
    error.mockRestore();
  }
});
