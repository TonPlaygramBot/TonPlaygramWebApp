import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import Lobby from './Lobby.jsx';
import Game from './Game.jsx';
import { createGame, legalMoves } from './rules.mjs';
import { preferences } from './settings.mjs';

const fixture = vi.hoisted(() => ({ close: vi.fn(), connect: vi.fn(), table: null }));
vi.mock('../../utils/socket.js', () => ({ socket: {} }));
vi.mock('../../components/GameLiveAvatarOverlay.jsx', () => ({ default: () => null }));
vi.mock('../../utils/telegram.js', () => ({ getTelegramFirstName: () => 'Dori' }));
vi.mock('./online.mjs', () => ({ connectBackgammon: fixture.connect }));
vi.mock('./Table.jsx', () => ({
  ROLL_TIME: 900,
  MOVE_TIME: 320,
  default: (props) => {
    fixture.table = props;
    return null;
  }
}));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
function render(path = '/games/backgammon/lobby') {
  act(() =>
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/games/backgammon/lobby" element={<Lobby />} />
          <Route path="/games/backgammon" element={<Game />} />
        </Routes>
      </MemoryRouter>
    )
  );
}
const button = (name) =>
  [...host.querySelectorAll('button')].find(
    (b) => b.textContent.trim() === name || b.ariaLabel === name || b.getAttribute('aria-label') === name
  );
const click = (name) => {
  expect(button(name), name).toBeDefined();
  act(() => button(name).click());
};
const advance = (ms) => act(() => vi.advanceTimersByTime(ms));
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.stubGlobal(
    'Audio',
    class {
      play() {
        return Promise.resolve();
      }
      pause() {}
    }
  );
  fixture.connect.mockImplementation(() => ({ close: fixture.close }));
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

it('opens the actual match with the chosen options and validates both tap and drag against legal dice', () => {
  render();
  click('Hard');
  click('Burgundy');
  click('Jade');
  click('Show legal moves');
  click('Play vs AI');
  expect(fixture.table).toMatchObject({ dice: 'jade', finish: 'dusk', showHints: false, localRival: true });
  expect(preferences().difficulty).toBe('hard');
  expect(fixture.connect).not.toHaveBeenCalled();
  vi.spyOn(Math, 'random').mockReturnValueOnce(0.95).mockReturnValueOnce(0.1);
  click('Roll dice');
  expect(fixture.table.choices).toHaveLength(0);
  advance(901);
  const first = fixture.table.choices[0],
    start = fixture.table.game;
  expect(start.dice).toEqual([6, 1]);
  act(() => fixture.table.onPoint(first.from, null));
  expect(fixture.table.selection).toBe(first.from);
  act(() => fixture.table.onPoint(24, null));
  expect(fixture.table.game).toBe(start);
  act(() => fixture.table.onPoint(first.from, null));
  act(() => fixture.table.onPoint(first.to, null));
  expect(fixture.table.game.lastMove).toEqual(first);
  advance(321);
  const next = fixture.table.choices[0];
  act(() => fixture.table.onPoint(next.to, next.from));
  expect(fixture.table.game.turn).toBe(1);
  click('Match menu');
  advance(5000);
  expect(fixture.table.game.phase).toBe('roll');
  click('Resume');
  advance(900);
  expect(fixture.table.game.phase).toBe('move');
  expect(fixture.table.choices).toEqual([]);
  const possible = legalMoves(fixture.table.game);
  advance(901);
  advance(571);
  expect(possible).toContainEqual(fixture.table.game.lastMove);
  click('Match menu');
  click('Back to lobby');
  expect(vi.getTimerCount()).toBe(0);
});

it('keeps an invite private until a code is complete and releases the waiting seat on exit', () => {
  render();
  click('Online');
  click('Join room');
  const submit = host.querySelector('footer button');
  expect(submit.disabled).toBe(true);
  const input = host.querySelector('input');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'ab23cd');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(submit.disabled).toBe(false);
  act(() => submit.click());
  expect(fixture.connect.mock.calls[0][1]).toEqual({ mode: 'join', code: 'AB23CD', name: 'Dori' });
  click('Back to lobby');
  expect(fixture.close).toHaveBeenCalledTimes(1);
});

it('loads safe defaults for malformed saved options', () => {
  localStorage.setItem('tpg.backgammon.v1', '{"finish":"__proto__","angle":99,"dice":"unknown"}');
  expect(preferences()).toEqual({
    finish: 'club',
    dice: 'ivory',
    angle: 0,
    hints: true,
    difficulty: 'normal'
  });
});

it('preserves the remote seat on a camera change without requesting a local AI actor', () => {
  render('/games/backgammon?mode=join&code=AB23CD');
  const game = createGame();
  act(() => fixture.connect.mock.calls[0][2]({
    code: 'AB23CD', status: 'playing', seat: 1, players: [{name:'Erion'}, {name:'Dori'}], game
  }));
  expect(fixture.table).toMatchObject({localRival:false, opponent:'Erion', seat:1, game});
  click('Change camera');
  expect(fixture.table.angle).toBe(1);
  expect(fixture.table.game).toBe(game);
  expect(fixture.connect).toHaveBeenCalledTimes(1);
});
