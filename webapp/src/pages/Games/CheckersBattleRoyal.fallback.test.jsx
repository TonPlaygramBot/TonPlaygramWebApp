// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('three', async (original) => ({
  ...(await original()),
  WebGLRenderer: class {
    constructor() { throw new Error('WebGL unavailable'); }
  }
}));
vi.mock('../../utils/socket.js', () => ({
  socket: { connected: true, on() {}, off() {}, emit() {} }
}));
vi.mock('../../utils/telegram.js', () => ({
  ensureAccountId: async () => 'qa', getTelegramFirstName: () => 'Player',
  getTelegramUsername: () => 'Player', getTelegramPhotoUrl: () => ''
}));
vi.mock('../../hooks/useTelegramBackButton.js', () => ({ default: () => {} }));

import CheckersBattleRoyal from './CheckersBattleRoyal.jsx';
import {isGameMuted, getGameVolume, setGameMuted, setGameVolume} from '../../utils/sound.js';

let host, root, audio;
const oldMute = isGameMuted();
const oldVolume = getGameVolume();
const nativeActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  setGameMuted(false);
  setGameVolume(1);
  audio = [];
  vi.stubGlobal('Audio', class {
    constructor(src) {
      this.src = src;
      this.play = vi.fn(async () => {});
      this.pause = vi.fn();
      audio.push(this);
    }
  });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setGameMuted(oldMute);
  setGameVolume(oldVolume);
  globalThis.IS_REACT_ACT_ENVIRONMENT = nativeActEnvironment;
});
async function mount(search = '?mode=ai') {
  await act(async () => root.render(
    <MemoryRouter initialEntries={['/games/checkersbattleroyal' + search]}>
      <CheckersBattleRoyal />
    </MemoryRouter>
  ));
}

it('opens a playable local board without WebGL and returns control after an AI move', async () => {
  await mount();
  const board = host.querySelector('table[aria-label="Checkers board"]');
  const dark = () => Array.from(board.querySelectorAll('td[aria-label$="dark checker"]'), cell => cell.getAttribute('aria-label'));
  const aiBefore = dark();
  expect(board.querySelectorAll('td')).toHaveLength(64);
  expect(aiBefore).toHaveLength(12);
  expect(board.querySelectorAll('td[aria-label$="light checker"]')).toHaveLength(12);
  await act(() => board.querySelector('button[aria-label="A3 light checker"]').click());
  expect(board.querySelector('button[aria-label="A3 light checker"]').getAttribute('aria-pressed')).toBe('true');
  await act(() => board.querySelector('button[aria-label="B4 empty, legal destination"]').click());
  expect(board.querySelector('td[aria-label="B4 light checker"]')).not.toBeNull();
  expect(board.querySelectorAll('button:not([disabled])')).toHaveLength(0);
  await act(async () => vi.advanceTimersByTimeAsync(1051));
  expect(dark()).not.toEqual(aiBefore);
  expect(board.querySelectorAll('button:not([disabled])').length).toBeGreaterThan(0);
  expect(host.querySelector('[role="status"]').textContent).toContain('Your turn');
});

it('keeps the existing online graphics-error screen and never offers offline moves', async () => {
  await mount('?mode=online&tableId=test&accountId=qa');
  expect(host.querySelector('table[aria-label="Checkers board"]')).toBeNull();
  expect(host.querySelector('[role="alert"]').textContent).toContain('The 3D board could not start');
});

it('shares move audio with the fallback and honors menu mute and live volume', async () => {
  await mount();
  const board = host.querySelector('table[aria-label="Checkers board"]');
  await act(() => setGameVolume(.35));
  await act(() => board.querySelector('button[aria-label="A3 light checker"]').click());
  await act(() => board.querySelector('button[aria-label="B4 empty, legal destination"]').click());
  const move = audio.find(clip => clip.src.includes('domino-pieces'));
  expect(move.volume).toBe(.35);
  expect(move.play).toHaveBeenCalledTimes(1);

  await act(() => host.querySelector('button[aria-controls="checkers-settings"]').click());
  await act(() => host.querySelector('button[aria-label="Mute game audio"]').click());
  expect(host.querySelector('button[aria-label="Unmute game audio"]').getAttribute('aria-pressed')).toBe('true');
  expect(move.volume).toBe(0);
  expect(move.pause).toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTimeAsync(1051));
  expect(move.play).toHaveBeenCalledTimes(1);
});
