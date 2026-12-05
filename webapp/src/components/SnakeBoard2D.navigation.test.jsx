import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import SnakeBoard2D from './SnakeBoard2D.jsx';

let host;
let root;
const nativeActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  globalThis.IS_REACT_ACT_ENVIRONMENT = nativeActEnvironment;
});

it('shows all 50 tiles, tokens and latest die result on the same match board', async () => {
  await act(() => root.render(<SnakeBoard2D players={[{ position: 6 }, { position: 0 }]}
    snakes={{ 15: 3 }} ladders={{ 6: { end: 20 } }} diceCells={{ 12: 2 }}
    currentTurn={0} diceEvent={{ phase: 'end', values: [2, 5] }} />));
  expect(host.querySelectorAll('td')).toHaveLength(50);
  expect(host.querySelector('td[aria-label="Tile 6, Ladder to 20, Player 1"]')).not.toBeNull();
  expect(host.querySelector('td[aria-label="Tile 15, Snake to 3"]')).not.toBeNull();
  expect(host.querySelector('td[aria-label="Tile 12, Bonus die"]')).not.toBeNull();
  expect(host.querySelector('[aria-label="Players at start"]').textContent).toBe('Start:2');
  expect(host.querySelector('[aria-live]').textContent).toBe('Turn: Player 1 · Rolled 2 + 5');
  expect(host.querySelector('td[aria-label="Tile 50, Finish"]')).not.toBeNull();
});

it('acknowledges new pending slides and requests restoration without changing the match', async () => {
  const onSlideComplete = vi.fn(), onRestore = vi.fn();
  const render = (id, position) => root.render(<SnakeBoard2D players={[{ position }]}
    slide={{ id }} onSlideComplete={onSlideComplete} onRestore={onRestore} />);
  await act(() => render(42, 6));
  await act(() => render(42, 7));
  expect(onSlideComplete.mock.calls).toEqual([[42, false]]);
  await act(() => render(43, 8));
  expect(onSlideComplete.mock.calls).toEqual([[42, false], [43, false]]);
  await act(() => host.querySelector('button').click());
  expect(onRestore).toHaveBeenCalledTimes(1);
  expect(host.querySelector('td[aria-label="Tile 8, Player 1"]')).not.toBeNull();
});
