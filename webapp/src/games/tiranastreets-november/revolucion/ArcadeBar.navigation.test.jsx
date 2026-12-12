import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, test, expect, vi } from 'vitest';
import { ArcadeBar, arcadeHUD } from './ArcadeBar';
import { begin, step } from './campaign.mjs';
import { commandArcade } from './arcade.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, player, state, send;

function render(story = true) {
  act(() => root.render(<ArcadeBar view={arcadeHUD(state)} story={story} send={send} />));
}
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  player = {
    selected: null, ammo: {ink: 3, chalk: 4, bloom: 0}, health: 80, armor: 14,
    guard: 0, stun: 0, fall: 0, action: null, stamina: 100
  };
  state = { duel: { player, message: '', messageTime: 0, score: 5 } };
  send = vi.fn();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function click(selector) {
  const button = host.querySelector(selector);
  expect(button, selector).toBeTruthy();
  act(() => button.click());
}

function pointer(button, type, id = 3, x = 300, y = 500) {
  const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, cancelable: true });
  Object.defineProperty(e, 'pointerId', { value: id });
  act(() => button.dispatchEvent(e));
}

function capture(selector) {
  const button = host.querySelector(selector);
  button.setPointerCapture = vi.fn();
  button.hasPointerCapture = () => true;
  button.releasePointerCapture = vi.fn();
  return button;
}

test('open, select, change and stow, keeping the session guard and dodge separate', () => {
  render(false);
  expect(host.querySelector('.rv-kit-sheet')).toBeNull();
  expect(host.querySelector('.rv-tag-ring')).toBeNull();
  click('[aria-label="Kit"]');
  expect(host.querySelector('button[data-kit="bloom"]').disabled).toBe(true);
  click('[aria-label="Select Foam pad · unlimited"]');
  expect(send).toHaveBeenLastCalledWith({ type: 'select', kind: 'pad' });
  player.selected = 'pad';
  render(false);
  expect(host.querySelector('.rv-tag-ring')).toBeTruthy();
  expect(host.querySelector('.rv-tag-guard')).toBeNull();
  expect(host.querySelector('.rv-tag-actions').children).toHaveLength(1);
  click('.rv-kit-toggle');
  click('[aria-label="Select Ink · 3 left"]');
  expect(send).toHaveBeenLastCalledWith({ type: 'select', kind: 'ink' });
  player.selected = 'ink';
  render(false);
  click('.rv-kit-toggle');
  click('.rv-kit-sheet header button');
  expect(send).toHaveBeenLastCalledWith({ type: 'select', kind: null });
});

test('one tag gesture survives HUD refresh, ignores other fingers and releases once outside', () => {
  player.selected = 'ink';
  render();
  const tag = capture('.rv-tag');
  pointer(tag, 'pointerdown');
  pointer(tag, 'pointerdown', 4);
  expect(tag.setPointerCapture.mock.calls).toEqual([[3]]);
  player.action = { phase: 'wind', wind: .2, age: .2, charge: .67, active: .1, follow: .1, recovery: .4 };
  const snapshot = arcadeHUD(state);
  render();
  expect(host.querySelector('.rv-tag-feedback').textContent).toEqual('Charge 67%');
  pointer(tag, 'pointermove', 4, 125, 120);
  pointer(tag, 'pointerup', 4);
  pointer(tag, 'pointermove', 3, 400, 350);
  pointer(tag, 'pointerup', 3, 400, 350);
  pointer(tag, 'lostpointercapture');
  expect(send.mock.calls.map(([e]) => e.type)).toEqual(['down', 'aim', 'up']);
  const move = send.mock.calls[1][0];
  expect(move.x).toBeGreaterThan(0);
  expect(move.y).toBeGreaterThan(0);
  player.ammo.ink = 2;
  Object.assign(player.action, {phase: 'recover', age: .6});
  render();
  expect(host.querySelector('.rv-tag-feedback').textContent).toEqual('Recover 50%');
  expect(snapshot.ammo.ink).toBe(3);
  expect(snapshot.action.phase).toBe('wind');
});

test('cancel, failed capture, blur and unmount cannot leave a held control latched', () => {
  player.selected = 'chalk';
  render();
  const tag = capture('.rv-tag');
  tag.setPointerCapture.mockImplementationOnce(() => { throw Error('pointer ended'); });
  pointer(tag, 'pointerdown');
  expect(send).not.toHaveBeenCalled();
  pointer(tag, 'pointerdown');
  pointer(tag, 'pointercancel');
  pointer(tag, 'lostpointercapture');
  pointer(tag, 'pointerdown');
  window.dispatchEvent(new Event('blur'));
  expect(tag.releasePointerCapture).toHaveBeenCalledWith(3);
  const guard = capture('.rv-tag-guard');
  pointer(guard, 'pointerdown');
  act(() => root.render(null));
  expect(send.mock.calls.map(([e]) => e.type)).toEqual(['down', 'cancel', 'down', 'cancel', 'guardOn', 'guardOff']);
  window.dispatchEvent(new Event('blur'));
  expect(send).toHaveBeenCalledTimes(6);
});

test('tap alternatives, feedback and blocked actions use the latest player state', () => {
  player.selected = 'pad';
  Object.assign(state.duel, { message: 'Tag +5', messageTime: .4 });
  render();
  expect(host.querySelector('.rv-tag-feedback').textContent).toBe('Tag +5');
  click('.rv-tag');
  click('.rv-tag-actions button:nth-child(2)');
  expect(send.mock.calls.map(([e]) => e.type)).toEqual(['down', 'up', 'dodge']);
  for (const field of ['stun', 'fall']) {
    player[field] = .85;
    render();
    click('.rv-tag');
    click('.rv-tag-guard');
    click('.rv-tag-actions button:nth-child(2)');
    player[field] = 0;
  }
  expect(send).toHaveBeenCalledTimes(3);
});

test('an Ink hold across real simulation steps spends one bubble only on release', () => {
  state = begin(0);
  send = command => commandArcade(state, command);
  const advance = ticks => {
    for (let i = 0; i < ticks; i++) step(state, {x: 0, y: 0, sprint: false, action: false}, 1 / 60);
    render();
  };
  render();
  click('.rv-kit-toggle');
  click('button[data-kit=ink]');
  advance(1);
  const tag = capture('.rv-tag');
  const start = state.duel.player.ammo.ink;
  pointer(tag, 'pointerdown');
  advance(25);
  expect(state.duel.held).toBe(true);
  expect(state.duel.player.ammo.ink).toBe(start);
  pointer(tag, 'pointerup');
  advance(2);
  expect(state.duel.held).toBe(false);
  expect(state.duel.player.ammo.ink).toBe(start - 1);
  advance(60);
  expect(state.duel.player.action).toBeNull();
  expect(state.duel.player.ammo.ink).toBe(start - 1);
  click('.rv-kit-toggle');
  click('.rv-kit-sheet header button');
  advance(1);
  expect(state.duel.player.selected).toBeNull();
  expect(host.querySelector('.rv-tag-ring')).toBeNull();
});
