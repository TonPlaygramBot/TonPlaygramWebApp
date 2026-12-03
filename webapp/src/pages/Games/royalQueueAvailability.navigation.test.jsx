import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { validateSeatTableRequest } from '../../../../bot/config/onlineGamePolicy.js';
import DominoRoyalLobby from './DominoRoyalLobby.jsx';
import ShootingRangeLobby from './ShootingRangeLobby.jsx';

const fixtures = vi.hoisted(() => {
  const listeners = new Map();
  const publish = (name, payload) => {
    for (const callback of [...(listeners.get(name) || [])]) callback(payload);
  };
  const on = (name, handler) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(handler);
  };
  const off = (name, handler) => listeners.get(name)?.delete(handler);
  const socket = {
    connected: true,
    on,
    off,
    once: (name, handler) => {
      const once = (payload) => { off(name, once); handler(payload); };
      on(name, once);
    },
    emit: vi.fn(),
    connect: () => publish('connect')
  };
  return {
    socket, listeners, publish, addTransaction: vi.fn(),
    refreshSocketAuthIdentity: vi.fn(), getAccountBalance: vi.fn()
  };
});
// The policy imports the Racing engine for track validation; it is unrelated here.
vi.mock('../../games/kartroyale/simulation.mjs', () => ({ TRACKS: [], normalizeTrack: (id) => id }));
vi.mock('../../utils/socket.js', () => ({
  socket: fixtures.socket,
  refreshSocketAuthIdentity: fixtures.refreshSocketAuthIdentity
}));
vi.mock('../../utils/api.js', () => ({
  addTransaction: fixtures.addTransaction,
  getAccountBalance: fixtures.getAccountBalance,
  get: vi.fn()
}));
vi.mock('../../utils/telegram.js', () => ({
  ensureAccountId: async () => 'qa-self',
  getTelegramId: () => 'qa-telegram',
  getTelegramUsername: () => 'Tester',
  getTelegramFirstName: () => 'Tester',
  getTelegramPhotoUrl: () => ''
}));
vi.mock('../../utils/avatarUtils.js', () => ({ loadAvatar: () => '' }));
vi.mock('../../components/GameLobbyHeader.jsx', () => ({ default: () => null }));
vi.mock('../../components/FlagPickerModal.jsx', () => ({ default: () => null }));
vi.mock('../../hooks/useTelegramBackButton.js', () => ({ default: () => {} }));
vi.mock('./DominoRoyal.jsx', () => ({ default: () => null }));
vi.mock('./ShootingRange.tsx', () => ({ default: () => null }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, container;
const tableId = 'domino-royal-2-qa';
const roster = [{ id: 'qa-self' }, { id: 'qa-other' }];
const button = (label) => [...container.querySelectorAll('button')].find(
  ({ textContent }) => textContent.trim() === label || textContent.includes(label)
);
const click = async (label) => act(async () => button(label).click());

async function mount(path, Lobby) {
  window.history.replaceState({}, '', path);
  await act(async () => root.render(
    <BrowserRouter><Routes>
      <Route path="/games/:game/lobby" element={<Lobby />} />
      <Route path="/games/:game" element={<p>Game opened</p>} />
    </Routes></BrowserRouter>
  ));
}
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  fixtures.socket.emit.mockReset();
  fixtures.addTransaction.mockReset().mockResolvedValue({});
  fixtures.getAccountBalance.mockReset().mockResolvedValue({ balance: 0 });
  fixtures.refreshSocketAuthIdentity.mockClear();
  fixtures.listeners.clear();
  window.sessionStorage.clear();
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

it('Domino sends valid TPG criteria after registration and resumes the exact started table once', async () => {
  let seats = 0;
  let firstRegisterAck;
  const start = { tableId, players: roster, stake: 100, meta: { variant: 'points', targetPoints: '51' } };
  fixtures.socket.emit.mockImplementation((name, payload, ack) => {
    if (name === 'register' && !firstRegisterAck) {
      firstRegisterAck = ack;
      return;
    }
    if (name === 'register') ack({ success: true });
    if (name === 'seatTable') {
      const result = validateSeatTableRequest(payload);
      expect(result).toMatchObject({
        ok: true,
        normalizedStake: 100,
        normalizedMaxPlayers: 2,
        safeMatchMeta: { token: 'TPG', variant: 'points', targetPoints: '51' }
      });
      seats++;
      ack(seats === 1
        ? { success: true, tableId, players: roster.slice(0, 1) }
        : { success: true, tableId, started: true, gameStart: start });
    }
  });
  await mount('/games/domino-royal/lobby', DominoRoyalLobby);
  await click('Hosted table matchmaking');
  await click('Points Race');
  await click('2 Players');
  await click('START');
  expect(seats).toBe(0);
  await act(async () => firstRegisterAck({ success: true }));
  expect(seats).toBe(1);
  expect(fixtures.addTransaction).not.toHaveBeenCalled();
  expect(window.location.pathname).toBe('/games/domino-royal/lobby');
  await act(async () => {
    fixtures.publish('disconnect');
    fixtures.publish('connect');
  });
  expect(seats).toBe(2);
  expect(fixtures.socket.emit.mock.calls.filter(([name]) => name === 'seatTable').at(-1)[1]).toMatchObject({ tableId, ready: true });
  await act(async () => fixtures.publish('gameStarted', start));
  expect(fixtures.addTransaction).toHaveBeenCalledTimes(1);
  expect(fixtures.addTransaction).toHaveBeenCalledWith('qa-telegram', -100, 'stake', { accountId: 'qa-self', tableId, game: 'domino' });
  expect(fixtures.socket.emit.mock.calls.some(([name]) => name === 'leaveLobby')).toBe(false);
  expect(window.location.pathname).toBe('/games/domino-royal');
  const params = new URLSearchParams(window.location.search);
  expect(params.get('tableId')).toBe(tableId);
  expect(params.get('game')).toBe('points');
  expect(params.get('token')).toBe('TPG');
});

it('Domino cancellation leaves the authenticated seat and ignores stale start events', async () => {
  fixtures.socket.emit.mockImplementation((name, payload, ack) => {
    if (name === 'register') ack({ success: true });
    if (name === 'seatTable') ack({ success: true, tableId, players: roster.slice(0, 1) });
  });
  await mount('/games/domino-royal/lobby', DominoRoyalLobby);
  await click('Hosted table matchmaking');
  await click('START');
  await click('Cancel matchmaking');
  expect(fixtures.socket.emit).toHaveBeenCalledWith('leaveLobby', expect.objectContaining({ tableId, accountId: 'qa-self' }));
  await act(async () => fixtures.publish('gameStart', { tableId, players: roster }));
  expect(fixtures.addTransaction).not.toHaveBeenCalled();
  expect(window.location.pathname).toBe('/games/domino-royal/lobby');
});

it('Shooting Range does not expose a paid unsupported queue and strips stale online options on free practice launch', async () => {
  await mount('/games/shootingrange/lobby?mode=online&tableId=stale&accountId=old&token=TPG&amount=100', ShootingRangeLobby);
  expect(button('Not available yet').disabled).toBe(true);
  expect(container.textContent).not.toContain('Stake');
  await click('START FREE VS AI');
  expect(fixtures.socket.emit).not.toHaveBeenCalled();
  expect(window.location.pathname).toBe('/games/shootingrange');
  const params = new URLSearchParams(window.location.search);
  expect(params.get('mode')).toBe('ai');
  for (const key of ['tableId', 'accountId', 'token', 'amount']) expect(params.has(key)).toBe(false);
});
