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
  await render(<DominoRoyalArena />);
  noChat();
  expect(host.querySelector('[data-action="gift"]')).not.toBeNull();
  expect(host.querySelector('#giftModal #giftSend')).not.toBeNull();
  const script = document.querySelector('script[data-domino-royal-script="true"]');
  expect(new URL(script.src).searchParams.get('v')).toBe(APP_BUILD);
});
