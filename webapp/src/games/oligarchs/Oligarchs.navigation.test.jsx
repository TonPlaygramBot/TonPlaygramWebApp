import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import Lobby from './Lobby.jsx';
import Game from './Game.jsx';
import { createGame } from './rules.mjs';
import { COST, FIELDS } from './fields.mjs';

const fixture = vi.hoisted(() => ({
  roll: vi.fn(),
  step: vi.fn(),
  send: vi.fn(),
  start: vi.fn(),
  close: vi.fn(),
  connect: vi.fn(),
  table: null,
  receive: null
}));
vi.mock('../../utils/socket.js', () => ({ socket: {} }));
vi.mock('../../utils/telegram.js', () => ({ getTelegramFirstName: () => 'Edi' }));
vi.mock('./arena.js', () => ({ ROLL_MS: 900 }));
vi.mock('./board.js', () => ({ STEP_MS: 180 }));
vi.mock('../../utils/ludoSfx.js', () => ({
  playLudoDiceRollSfx: fixture.roll,
  playLudoTokenStepSfx: fixture.step
}));
vi.mock('./VideoCall.jsx', () => ({ default: ({ code }) => <span data-call={code} /> }));
vi.mock('./online.mjs', () => ({ connectOligarchs: fixture.connect }));
vi.mock('./Table.jsx', () => ({
  default: (props) => {
    fixture.table = props;
    return null;
  }
}));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;

function ActiveGame() {
  const location = useLocation();
  return (
    <>
      <output data-query={location.search} />
      <Game />
    </>
  );
}
function render() {
  act(() =>
    root.render(
      <MemoryRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        initialEntries={['/games/oligarchs/lobby']}
      >
        <Routes>
          <Route path="/games/oligarchs/lobby" element={<Lobby />} />
          <Route path="/games/oligarchs" element={<ActiveGame />} />
          <Route path="/games" element={<h2>Games</h2>} />
        </Routes>
      </MemoryRouter>
    )
  );
}
const button = (name) =>
  [...host.querySelectorAll('button')].find(
    (b) => b.textContent.trim() === name || b.getAttribute('aria-label') === name
  );
function click(name) {
  const element = button(name);
  expect(element, name).toBeDefined();
  expect(element.disabled, name).toBe(false);
  act(() => element.click());
}
function inputCode(value) {
  const target = host.querySelector('[aria-label="Kodi i dhomës"]');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(target, value);
    target.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const advance = (ms) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const emit = (state) =>
  act(() => {
    fixture.receive(state);
  });
function waiting(seat) {
  return {
    code: 'AB23CD',
    seat,
    host: 0,
    status: 'waiting',
    game: createGame(),
    revision: 2,
    deadline: Date.now() + 60000,
    players: ['Edi', 'Ina', null, null].map((name) => name && { name, connected: true, bot: false })
  };
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  fixture.table = null;
  fixture.connect.mockImplementation((socket, options, receive) => {
    fixture.receive = receive;
    return { send: fixture.send, start: fixture.start, close: fixture.close };
  });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('navigates back to Games without opening or reserving a room', () => {
  render();
  click('Kthehu te lojërat');
  expect(host.textContent).toBe('Games');
  expect(fixture.connect).not.toHaveBeenCalled();
});

it('checks the invite code, normalizes lowercase letters and sends only the private join request', () => {
  render();
  click('Online');
  click('Me kod');
  inputCode('a?b2');
  expect(button('Hyr në dhomë').disabled).toBe(true);
  expect(fixture.connect).not.toHaveBeenCalled();
  inputCode('ab23cd');
  click('Hyr në dhomë');
  expect(fixture.connect).toHaveBeenCalledTimes(1);
  expect(fixture.connect.mock.calls[0][1]).toMatchObject({ mode: 'join', code: 'AB23CD', name: 'Edi' });
  emit(waiting(1));
  expect(host.querySelector('[data-call]')).toBeNull();
  expect(button('Nis me AI në vendet e lira')).toBeUndefined();
  click('Kthehu në menu');
  expect(fixture.close).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

it('plays a fork, buys and develops a lot, pauses the AI and cleans up all timers on exit', () => {
  render();
  click('E lehtë');
  click('Nis lojën');
  expect(host.querySelector('output').dataset.query).toBe('?mode=ai&level=easy');
  expect(fixture.connect).not.toHaveBeenCalled();
  expect(fixture.table).toMatchObject({ seat: 0, view: 0, game: { turn: 0, phase: 'roll' } });
  click('Ndrysho kamerën');
  expect(fixture.table.view).toBe(1);
  act(() => fixture.table.onTile(4));
  expect(host.querySelector('.olg-detail').textContent).toContain(FIELDS[4].name);
  click('Mbyll detajet');

  vi.spyOn(Math, 'random').mockReturnValue(0.52);
  click('Hidh zarin');
  expect(fixture.roll).toHaveBeenCalledTimes(1);
  expect(fixture.table.game).toMatchObject({ phase: 'route', dice: 4 });
  const normal = FIELDS[4].name + ' · falas';
  expect(button(normal)).toBeUndefined();
  advance(1000);
  click(normal);
  expect(fixture.table.game.lastPath).toEqual([1, 2, 3, 4]);
  expect(fixture.step).not.toHaveBeenCalled();
  advance(900);
  expect(fixture.step).toHaveBeenCalledTimes(4);
  expect(fixture.roll).toHaveBeenCalledTimes(1);
  click('Bli për ' + FIELDS[4].price);
  expect(fixture.table.game.lots[4]).toMatchObject({ owner: 0, level: 0 });
  click('Pronat');
  click('Zhvillo −' + COST);
  expect(fixture.table.game.lots[4]).toMatchObject({ owner: 0, level: 1 });
  expect(fixture.table.game.players[0].cash).toBe(createGame().players[0].cash - FIELDS[4].price - COST);
  expect(fixture.table.game.turn).toBe(1);
  click('Menuja');
  advance(5000);
  expect(fixture.roll).toHaveBeenCalledTimes(1);
  click('Mbyll');
  advance(700);
  expect(fixture.roll).toHaveBeenCalledTimes(2);
  expect(fixture.table.game.lastRoll.seat).toBe(1);
  click('Menuja');
  click('Largohu nga loja');
  expect(vi.getTimerCount()).toBe(0);
});

it('starts a private host table, waits for server decisions and hides calls while reconnecting', () => {
  render();
  click('Online');
  click('Krijo dhomë');
  click('Krijo tavolinë');
  expect(fixture.connect.mock.calls[0][1]).toMatchObject({ mode: 'host' });
  const packet = waiting(0);
  emit(packet);
  expect(button(packet.code)).toBeDefined();
  click('Nis me AI në vendet e lira');
  expect(fixture.start).toHaveBeenCalledTimes(1);
  expect(fixture.table).toBeNull();
  const players = packet.players.map((p, i) => p || { name: 'AI ' + i, bot: true, connected: false });
  const playing = { ...packet, players, status: 'playing', revision: 3 };
  emit(playing);
  expect(host.querySelector('[data-call]').dataset.call).toBe(packet.code);
  click('Hidh zarin');
  expect(fixture.send).toHaveBeenCalledWith({ type: 'roll' });
  expect(fixture.table.game.dice).toBe(0);
  emit({ ...playing, status: 'reconnecting' });
  expect(host.querySelector('[data-call]')).toBeNull();
  expect(button('Hidh zarin')).toBeUndefined();
  emit({ ...playing, revision: 4, game: { ...playing.game, turn: 1 } });
  advance(60000);
  expect(fixture.send).toHaveBeenCalledTimes(1);
  emit({
    ...playing,
    revision: 5,
    status: 'finished',
    game: { ...playing.game, phase: 'finished', winner: 0, winners: [0, 1] }
  });
  expect(host.querySelector('[role=dialog]').textContent).toContain('Edi & Ina barazuan');
  expect(host.querySelector('[data-call]')).toBeNull();
  click('Kthehu në menu');
  expect(fixture.close).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

it('keeps quick matchmaking separate from private invitations', () => {
  render();
  click('Online');
  click('Gjej lojtarë');
  expect(fixture.connect.mock.calls[0][1]).toMatchObject({ mode: 'quick' });
  emit({ ...waiting(0), host: null });
  expect(host.textContent).toContain('Po kërkojmë lojtarë');
  expect(button('AB23CD')).toBeUndefined();
  expect(button('Nis me AI në vendet e lira')).toBeUndefined();
  click('Kthehu në menu');
  expect(fixture.close).toHaveBeenCalledTimes(1);
});

it('returns an expired reservation to the lobby without a permanent reconnecting indicator', () => {
  render();
  click('Online');
  click('Krijo dhomë');
  click('Krijo tavolinë');
  const packet = waiting(0);
  const players = packet.players.map((p) => p || { name: 'AI', bot: true, connected: false });
  emit({ ...packet, players, status: 'playing' });
  emit({ ...packet, players, status: 'reconnecting' });
  expect(host.textContent).toContain('Po rilidhemi');
  const fail = fixture.connect.mock.calls[0][3];
  act(() => fail('Vendi yt nuk është më i lirë.'));
  expect(host.textContent).not.toContain('Po rilidhemi');
  expect(host.querySelector('[role=alert]').textContent).toBe('Vendi yt nuk është më i lirë.');
  click('Kthehu në menu');
  expect(fixture.close).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});
