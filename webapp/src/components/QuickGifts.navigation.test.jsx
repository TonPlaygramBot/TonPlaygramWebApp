import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import GiftPopup from './GiftPopup.jsx';
import NftGiftCard from './NftGiftCard.jsx';
import { MemoryRouter } from 'react-router-dom';
import GameGiftTool, { attachGameTool } from './gifts/GameGiftTool.jsx';
import { gearFor, gameAt, giftsFor, recipients } from './gifts/gameGear.js';
import { gameTokenUrl } from './gifts/gameToken.js';
import { selectedGear, equipGear } from './gifts/gearSelection.js';
import { NFT_GIFTS, GIFT_BY_ID } from '../utils/nftGifts.js';
import { sendGift, getAccountInfo, convertGifts } from '../utils/api.js';
import { ensureAccountId } from '../utils/telegram.js';

vi.mock('../utils/api.js', () => ({
  sendGift: vi.fn(),
  convertGifts: vi.fn(),
  getAccountInfo: vi.fn(),
  createAccount: vi.fn()
}));
vi.mock('../utils/telegram.js', () => ({
  getPlayerId: () => 'me',
  ensureAccountId: vi.fn(),
  getTelegramId: vi.fn()
}));
vi.mock('../utils/google.js', () => ({ loadGoogleProfile: vi.fn() }));
vi.mock('../utils/sound.js', () => ({ getGameVolume: () => 0, isGameMuted: () => true }));
vi.mock('../utils/giftSounds.js', () => ({ giftSounds: {} }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const query = (s) => document.querySelector(s);
const tap = (s) => act(async () => query(s).click());
const render = (component) => act(async () => root.render(component));
const seats = [{ id: 'me' }, { id: 'ava', name: 'Ava' }, { name: 'Bot', isAI: true }];
const popup = (props) => <GiftPopup open players={seats} {...props} />;
beforeEach(() => {
  window.history.replaceState({}, '', '/games/ludobattleroyal');
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  ensureAccountId.mockResolvedValue('me');
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.resetAllMocks();
  vi.useRealTimers();
});

it('covers every catalog entry and prioritises gifts for the current match, excluding the lobby', () => {
  expect(new Set(NFT_GIFTS.map((g) => gearFor(g.id).game)).size).toBe(16);
  expect(new Set(NFT_GIFTS.map((g) => gearFor(g.id).title)).size).toBe(NFT_GIFTS.length);
  expect(new Set(NFT_GIFTS.map(gameTokenUrl)).size).toBe(NFT_GIFTS.length);
  for (const g of NFT_GIFTS) {
    expect(gameTokenUrl(g)).toMatch(/^data:image\/svg\+xml;.*\.svg$/);
    expect(gearFor(g.id).title).toBeTruthy();
    expect(gearFor(g.id).tool).toMatch(/^(tap|drag|hold)$/);
  }
  expect(gearFor(giftsFor(gameAt('/games/domino-royal'))[0].id).game).toBe('Domino');
  expect(gameAt('/games/ludobattleroyal/lobby')).toBeNull();
  expect(gameAt('/games/snake/mp')).toBe('snake');
  expect(
    recipients([{ id: '1' }, { id: 'ai-1' }, { id: '2', isHuman: false, isOnlineRemote: true }], 0).map(
      (x) => x.practice
    )
  ).toEqual([true, false]);
});

it('one gift tap + one priced seat tap delivers once even on double tap', async () => {
  const onGiftSent = vi.fn(),
    onClose = vi.fn();
  sendGift.mockResolvedValue({ success: true, giftId: 'receipt' });
  await render(popup({ onGiftSent, onClose }));
  await tap('.qg-grid button');
  expect(sendGift).not.toHaveBeenCalled();
  const seat = query('.qg-players button');
  expect(seat.textContent).toMatch(/AvaSend · .*TPG/);
  await act(async () => {
    seat.click();
    seat.click();
  });
  expect(sendGift).toHaveBeenCalledTimes(1);
  expect(sendGift).toHaveBeenCalledWith('me', 'ava', giftsFor('ludobattleroyal')[0].id);
  expect(onGiftSent.mock.calls[0][0]).toMatchObject({ from: 0, to: 1, practice: false });
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('a computer seat triggers only the local animation', async () => {
  const onGiftSent = vi.fn();
  await render(popup({ onGiftSent }));
  await tap('.qg-grid button');
  await tap('.qg-players button:last-child');
  expect(ensureAccountId).not.toHaveBeenCalled();
  expect(sendGift).not.toHaveBeenCalled();
  expect(onGiftSent.mock.calls[0][0]).toMatchObject({ to: 2, practice: true });
});

it('cancels delivery when a seat changes during identity resolution', async () => {
  let finish;
  ensureAccountId.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  await render(popup({}));
  await tap('.qg-grid button');
  await tap('.qg-players button');
  await render(popup({ players: [seats[0], { id: 'different' }] }));
  await act(async () => finish('me'));
  expect(query('[role=alert]').textContent).toMatch(/left the table/);
  expect(sendGift).not.toHaveBeenCalled();
});

it('does not celebrate or replay an uncertain debit', async () => {
  const onGiftSent = vi.fn();
  sendGift.mockResolvedValue({ error: 'Transfer unconfirmed. Check your history.' });
  await render(popup({ onGiftSent, recipient: seats[1] }));
  await tap('.qg-grid button');
  await tap('.qg-players button');
  expect(query('[role=alert]').textContent).toMatch(/unconfirmed/);
  expect(query('.qg-players button').disabled).toBe(true);
  expect(onGiftSent).not.toHaveBeenCalled();
});

it('equips an owned instance and converts its recorded value with explicit confirmation', async () => {
  getAccountInfo.mockResolvedValue({ gifts: [{ gift: 'fireworks', _id: 'my-item', price: 200 }] });
  convertGifts.mockResolvedValue({ success: true, conversion: { net: 180 }, gifts: [] });
  await render(<NftGiftCard accountId="me" />);
  await tap('.gift-shelf-items button');
  await tap('.gift-gear-equip');
  expect(selectedGear('me')).toBe('my-item');
  expect(selectedGear('another')).toBeNull();
  await tap('.gift-shelf-items button');
  await tap('.gift-inventory-meta .gift-secondary');
  expect(query('.gift-order-summary').textContent).toMatch(/200 TPG.*20 TPG.*180 TPG/);
  expect(convertGifts).not.toHaveBeenCalled();
  getAccountInfo.mockResolvedValue({ gifts: [] });
  await tap('.gift-inventory-meta .gift-primary');
  expect(convertGifts).toHaveBeenCalledWith('me', ['my-item'], 'burn');
  expect(selectedGear('me')).toBeNull();
  expect(query('.gift-shelf-items')).toBeNull();
});

it.each([
  ['fireworks', 'polyline'],
  ['laugh_bomb', 'text'],
  ['lucky_dice', 'circle']
])('tracks independent touches and releases all resources for %s', (id, part) => {
  vi.useFakeTimers();
  const detach = attachGameTool(host, GIFT_BY_ID[id]);
  const dispatch = (type, pointerId) =>
    host.dispatchEvent(
      Object.assign(new MouseEvent(type, { bubbles: true, clientX: 64, clientY: 64 }), { pointerId })
    );
  try {
    dispatch('pointerdown', 1);
    // Focus leaving the previously selected control is part of a normal tap.
    host.dispatchEvent(new Event('blur'));
    dispatch('pointerdown', 2);
    dispatch('pointermove', 2);
    expect(host.querySelector('svg').children.length).toBe(2);
    expect(host.querySelector(part)).toBeTruthy();
    dispatch('pointercancel', 2);
    expect(host.querySelector('svg').children.length).toBe(1);
    dispatch('pointerup', 1);
    vi.advanceTimersByTime(300);
    expect(host.querySelector('svg').children.length).toBe(0);
    dispatch('pointerdown', 3);
    window.dispatchEvent(new Event('blur'));
    expect(host.querySelector('svg').children.length).toBe(0);
    dispatch('pointerdown', 4);
  } finally {
    detach();
  }
  expect(host.children.length).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

it('keeps the animated receipt in games without a seat flight', async () => {
  await render(popup({ players: [seats[0], seats[2]] }));
  await tap('.qg-grid button');
  await tap('.qg-players button');
  expect(query('.qg-success').textContent).toContain('Cheered Bot');
  expect(sendGift).not.toHaveBeenCalled();
});

it('loads a verified tool only inside a match and removes it on ownership change', async () => {
  localStorage.setItem('accountId', 'me');
  equipGear('me', 'a');
  getAccountInfo.mockResolvedValue({ accountId: 'me', gifts: [{ _id: 'a', gift: 'fireworks' }] });
  const at = (route) => (
    <MemoryRouter key={route} initialEntries={[route]}>
      <GameGiftTool />
    </MemoryRouter>
  );
  await render(at('/games/ludobattleroyal/lobby'));
  expect(getAccountInfo).not.toHaveBeenCalled();
  await render(at('/games/ludobattleroyal'));
  expect(getAccountInfo).toHaveBeenCalledWith('me');
  expect(query('body > svg').style.pointerEvents).toBe('none');
  await render(at('/games'));
  expect(query('body > svg')).toBeNull();
  getAccountInfo.mockResolvedValue({ accountId: 'me', gifts: [] });
  await render(at('/games/texasholdem'));
  expect(query('body > svg')).toBeNull();
  expect(selectedGear('me')).toBeNull();
});

it('opens owned game tools on demand, de-duplicates designs and equips without charging', async () => {
  const onClose = vi.fn();
  const owned = [
    { _id: 'one', gift: 'lucky_dice' },
    { _id: 'two', gift: 'lucky_dice' },
    { _id: 'three', gift: 'fireworks' },
    { _id: 'four', gift: 'laugh_bomb', deviceOnly: true },
    { _id: 'old', gift: 'retired' }
  ];
  equipGear('me', 'two');
  getAccountInfo.mockResolvedValue({ accountId: 'me', gifts: owned });
  await render(popup({ onClose }));
  expect(getAccountInfo).not.toHaveBeenCalled();
  await tap('.qg-mode button:last-child');
  expect(document.querySelectorAll('.qg-tools>button').length).toBe(2);
  expect(query('.qg-tools>button').textContent).toContain('Remove');
  expect(query('.qg-tools>button:last-child').textContent).toContain('Drag trail');
  expect(query('.qg-players')).toBeNull();
  await tap('.qg-tools>button:last-child');
  expect(selectedGear('me')).toBe('three');
  expect(onClose).toHaveBeenCalledOnce();
  expect(sendGift).not.toHaveBeenCalled();
  expect(convertGifts).not.toHaveBeenCalled();
});

it('ignores stale account inventory and can retry or switch safely back to the send sheet', async () => {
  getAccountInfo.mockResolvedValueOnce({ accountId: 'different', gifts: [{ gift: 'fireworks', _id: 'x' }] });
  await render(popup({}));
  await tap('.qg-mode button:last-child');
  expect(query('.qg-tools [role=alert]')).toBeTruthy();
  expect(query('.qg-tools>button')).toBeNull();
  getAccountInfo.mockResolvedValueOnce({ accountId: 'me', gifts: [] });
  await tap('.qg-tools .gift-secondary');
  expect(query('.qg-tools').textContent).toContain('No tools');
  await tap('.qg-mode button:first-child');
  expect(query('.qg-grid')).toBeTruthy();
  expect(selectedGear('me')).toBeNull();
  expect(sendGift).not.toHaveBeenCalled();
});

it('keeps the named receipt instead of flying to a replacement after confirmed payment', async () => {
  let finish;
  const onGiftSent = vi.fn();
  const onClose = vi.fn();
  sendGift.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  await render(popup({ onGiftSent, onClose }));
  await tap('.qg-grid button');
  await tap('.qg-players button');
  await render(popup({ onGiftSent, onClose, players: [seats[0], { id: 'next', name: 'Next occupant' }] }));
  await act(async () => finish({ success: true, giftId: 'confirmed' }));
  expect(query('.qg-success').textContent).toContain('Sent to Ava');
  expect(query('.tpg-flight')).toBeNull();
  expect(onGiftSent).not.toHaveBeenCalled();
  expect(sendGift).toHaveBeenCalledTimes(1);
});

it('a game can mount its own player in seat 1 and cheer seat 0 without touching the account', async () => {
  const sent = vi.fn();
  await render(
    popup({ players: [{ index: 0, name: 'Other', isAI: true }], senderIndex: 1, onGiftSent: sent })
  );
  await tap('.qg-grid button');
  await tap('.qg-players button');
  expect(query('.tpg-flight').textContent).toContain('Cheered Other');
  expect(sent.mock.calls[0][0]).toMatchObject({ from: 1, to: 0, practice: true });
  expect(sendGift).not.toHaveBeenCalled();
  await render(null);
  expect(query('.tpg-flight')).toBeNull();
});

it('shows stable seats before choosing, distinguishes free cheers, and clears spend on search', async () => {
  await render(popup());
  const seat = query('.qg-players button.qg-paid');
  const cheer = query('.qg-players button.qg-cheer');
  expect(seat.disabled).toBe(true);
  expect(cheer.disabled).toBe(true);
  await tap('.qg-grid button');
  expect(query('.qg-players button')).toBe(seat);
  expect(seat.disabled).toBe(false);
  expect(seat.textContent).toContain('200 TPG');
  expect(cheer.textContent).toContain('Cheer · Free');
  const field = query('.qg-search input');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, 'double six');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(seat.disabled).toBe(true);
  expect(query('.qg-grid strong').textContent).toBe('Double Six');
  expect(query('.qg-grid img').src).toMatch(/tiles\.webp$/);
  await tap('.qg-players button');
  expect(sendGift).not.toHaveBeenCalled();
});

it('uses local game renders without a canvas and falls back to the same token if WebP fails', async () => {
  await render(popup());
  const images = [...document.querySelectorAll('.qg-grid img')];
  expect(new Set(images.map(img=>img.src)).size).toBe(16);
  expect(new Set(images.map(img=>img.src+img.style.objectPosition)).size).toBe(NFT_GIFTS.length);
  expect(query('.qg-grid canvas')).toBeNull();
  const first = images[0];
  expect(first.loading || first.getAttribute('loading')).toBe('lazy');
  await act(async () => first.dispatchEvent(new Event('error')));
  expect(first.getAttribute('src')).toBe(gameTokenUrl(giftsFor('ludobattleroyal')[0]));
  await tap('.qg-grid button');
  expect(query('.qg-grid img').getAttribute('src')).toBe(first.getAttribute('src'));
});

function gesture(element, type, pointerId, clientX, clientY) {
  element.dispatchEvent(
    Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY }), { pointerId })
  );
}

it('previews the real trail in local coordinates and returns to the same uncharged selection', async () => {
  await render(popup());
  await tap('.qg-grid button');
  const grid = query('.qg-grid');
  grid.scrollTop = 122;
  await tap('.qg-try');
  expect(grid.hidden).toBe(true);
  expect(query('.qg-send').hidden).toBe(true);
  const pad = query('.tpg-gesture-pad');
  pad.setPointerCapture = vi.fn();
  pad.getBoundingClientRect = () => ({ left: 50, top: 120, width: 220 });
  gesture(pad, 'pointerdown', 9, 51, 193);
  expect(pad.setPointerCapture).toHaveBeenCalledWith(9);
  for (let i = 0; i < 140; i++) gesture(pad, 'pointermove', 9, 51 + i, 193);
  const points = pad.querySelector('polyline').getAttribute('points').split(' ');
  expect(points[0]).toBe('1,73');
  expect(points.at(-1)).toBe('140,73');
  expect(points.length).toBeLessThanOrEqual(37);
  gesture(pad, 'lostpointercapture', 9, 190, 193);
  expect(pad.querySelector('svg').childElementCount).toBe(0);
  await tap('.qg-paid');
  expect(ensureAccountId).not.toHaveBeenCalled();
  await tap('.qg-trial > button');
  expect(grid.scrollTop).toBe(122);
  expect(grid.hidden).toBe(false);
  expect(query('.qg-grid button').getAttribute('aria-pressed')).toBe('true');
  expect(pad.childElementCount).toBe(0);
  expect(selectedGear('me')).toBeNull();
  expect(sendGift).not.toHaveBeenCalled();
  expect(getAccountInfo).not.toHaveBeenCalled();
});

it('ends a trial and clears the order if the intended recipient changes', async () => {
  await render(popup());
  await tap('.qg-grid button');
  await tap('.qg-try');
  await render(popup({ players: [seats[0], { id: 'elsewhere', name: 'Bee' }] }));
  expect(query('.tpg-gesture-pad')).toBeNull();
  expect(query('.qg-paid').disabled).toBe(true);
  expect(sendGift).not.toHaveBeenCalled();
});

it('only measures the touches inside the collection trial, and stops the clock on exit', async () => {
  vi.useFakeTimers();
  getAccountInfo.mockResolvedValue({ gifts: [{ gift: 'laugh_bomb', _id: 'my-clock', price: 300 }] });
  await render(<NftGiftCard accountId="me" />);
  await tap('.gift-shelf-items button');
  await tap('.gift-view-modes button:nth-child(3)');
  const pad = query('.tpg-gesture-pad');
  gesture(document.body, 'pointerdown', 1, 55, 55);
  expect(pad.querySelector('text')).toBeNull();
  gesture(pad, 'pointerdown', 2, 80, 73);
  vi.advanceTimersByTime(600);
  gesture(pad, 'pointerdown', 3, 144, 75);
  vi.advanceTimersByTime(700);
  const timers = Array.from(pad.querySelectorAll('text'), el => el.textContent);
  expect(timers).toEqual(['1.3s', '0.7s']);
  gesture(pad, 'pointerup', 3, 144, 75);
  vi.advanceTimersByTime(300);
  expect(pad.querySelector('text').textContent).toBe('1.6s');
  await tap('.gift-view-modes button:first-child');
  expect(pad.childElementCount).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
  expect(convertGifts).not.toHaveBeenCalled();
  expect(sendGift).not.toHaveBeenCalled();
});
