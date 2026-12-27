import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import TacticsBoard from './TacticsBoard.jsx';
import { awardBadge, readBadges } from './tactics.mjs';
import ChessBattleRoyalLobby from '../../pages/Games/ChessBattleRoyalLobby.jsx';

const account = vi.hoisted(() => ({ balance: vi.fn(), emit: vi.fn() }));
vi.mock('../../utils/api.js', () => ({
  getAccountBalance: account.balance,
  getOnlineCount: async () => ({ count: 5 }),
  getOnlineUsers: async () => []
}));
vi.mock('../../utils/socket.js', () => ({
  socket: { connected: true, emit: account.emit, off: vi.fn(), on: vi.fn() },
  refreshSocketAuthIdentity: vi.fn()
}));
vi.mock('../../utils/telegram.js', () => ({
  ensureAccountId: async () => 'test-player',
  getTpcAccountId: () => 'test-player',
  getTelegramId: () => null,
  getTelegramFirstName: () => 'Player',
  getTelegramPhotoUrl: () => '',
  getTelegramUsername: () => 'guest'
}));
vi.mock('../../utils/avatarUtils.js', () => ({ loadAvatar: () => '' }));
vi.mock('../../components/GameLobbyHeader.jsx', () => ({
  default: () => null
}));
vi.mock('../../components/RoomSelector.jsx', () => ({ default: () => null }));
vi.mock('../../components/FlagPickerModal.jsx', () => ({
  default: () => null
}));
vi.mock('../../pages/Games/ChessBattleRoyal.jsx', () => ({
  default: () => null
}));

let host, root;
const key = 'chessBattleRoyal.tactics.v1';
const find = (selector) => host.querySelector(selector);
const tap = (selector) => act(async () => find(selector).click());
const sq = (name) => tap('[data-square="' + name + '"]');
async function pick(index) {
  await act(async () => {
    const picker = find('.chess-tactics select');
    picker.value = String(index);
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
const advance = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });

beforeEach(() => {
  vi.useFakeTimers();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

it('the chess lobby keeps the private game code without opening tactics or joining a table', async () => {
  await act(async () =>
    root.render(
      <MemoryRouter
        initialEntries={[
          '/games/chessbattleroyal/lobby?tableId=chess-2-host-CLUB'
        ]}
      >
        <ChessBattleRoyalLobby />
      </MemoryRouter>
    )
  );
  expect(find('input').value).toBe('CLUB');
  expect(find('dialog')).toBeNull();
  expect(find('button[aria-label="Close tactics"]')).toBeNull();
  expect(account.emit).not.toHaveBeenCalled();
  expect(account.balance).not.toHaveBeenCalled();
});

// The tactics entry was removed from the production lobby in 7f769d2d.
// Exercise the retained puzzle component directly, including close and resume.
it('closes a solved puzzle and resumes on the next board without joining a table', async () => {
  const close = vi.fn(() => root.render(null));
  const open = () => act(async () => root.render(<TacticsBoard onClose={close} />));
  await open();
  expect(host.querySelectorAll('[data-square]')).toHaveLength(64);
  await sq('h5');
  expect(find('[data-square=f7]').classList.contains('take')).toBe(true);
  await sq('f7');
  expect(find('.ct-note.won').textContent).toContain('Checkmate');
  await tap('button[aria-label="Close tactics"]');
  expect(close).toHaveBeenCalledOnce();
  expect(find('dialog')).toBeNull();
  expect(account.emit).not.toHaveBeenCalled();
  expect(account.balance).not.toHaveBeenCalled();
  await open();
  expect(find('.chess-tactics select').value).toBe('1');
  expect(find('.ct-board button').dataset.square).toBe('h1');
});

it('reveals a hint, awards a clean star on a new attempt, and never demotes existing stars', async () => {
  await act(async () => root.render(<TacticsBoard onClose={() => {}} />));
  await tap('.ct-actions .next');
  expect(host.querySelectorAll('.ct-board .hint')).toHaveLength(1);
  await tap('.ct-actions .next');
  expect(host.querySelectorAll('.ct-board .hint')).toHaveLength(2);
  await sq('h5');
  await sq('f7');
  expect(readBadges()).toEqual({ school: 1 });
  await tap('.ct-actions button');
  await sq('h5');
  await sq('f7');
  expect(readBadges()).toEqual({ school: 2 });
  expect(awardBadge(readBadges(), 'school', false)).toEqual({ school: 2 });
});

it('cancels promotion, explains a failed promotion and retries on the original position', async () => {
  await act(async () => root.render(<TacticsBoard onClose={() => {}} />));
  await pick(5);
  await sq('f7');
  await sq('f8');
  await tap('[aria-label="Cancel promotion"]');
  expect(find('.ct-promote')).toBeNull();
  await sq('f8');
  await tap('[aria-label="Promote to queen"]');
  expect(find('.ct-note.retry')).toBeTruthy();
  expect(readBadges()).toEqual({});
  await tap('.ct-actions .next');
  await sq('f7');
  await sq('f8');
  await tap('[aria-label="Promote to knight"]');
  expect(readBadges()).toEqual({ promote: 1 });
});

it('interrupts a pending reply on restart and puzzle changes, then plays exactly one defence', async () => {
  await act(async () => root.render(<TacticsBoard onClose={() => {}} />));
  await pick(6);
  await sq('f6');
  await sq('f7');
  expect(find('.ct-note.reply')).toBeTruthy();
  expect(find('[data-square=h8]').disabled).toBe(true);
  await tap('.ct-actions button');
  await advance();
  expect(find('[data-square=f6]').getAttribute('aria-label')).toContain(
    'White king'
  );
  await sq('f6');
  await sq('f7');
  await pick(7);
  await advance();
  expect(find('.ct-turn').textContent).toContain('Black to move');
  await sq('g8');
  await sq('f8');
  await advance();
  await advance();
  expect(find('.ct-turn').textContent).toContain('g1–h1');
  await sq('f8');
  await sq('f1');
  expect(readBadges()).toEqual({ quiet: 2 });
});

it('validates local storage and supports storage-blocked play', () => {
  localStorage.setItem(key, '{"invalid":2,"school":-1,"rank":1}');
  expect(readBadges()).toEqual({ rank: 1 });
  localStorage.setItem(key, 'bad json');
  expect(readBadges()).toEqual({});
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  expect(awardBadge({}, 'rank', true)).toEqual({ rank: 2 });
});
