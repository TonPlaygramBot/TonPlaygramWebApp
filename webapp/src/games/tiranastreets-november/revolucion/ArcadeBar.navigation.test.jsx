import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, test, expect, vi } from 'vitest';
import { ArcadeBar, arcadeHUD } from './ArcadeBar';
import { begin, step } from './campaign.mjs';
import { commandArcade, kits, novaPulses } from './arcade.mjs';
import { tick } from './fixedClock.mjs';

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
    selected: null, ammo: {ink: 3, chalk: 4, bloom: 0, nova: 1, flare: 2}, health: 80, armor: 14,
    guard: 0, stun: 0, fall: 0, action: null, stamina: 100
  };
  state = { duel: { player, message: '', messageTime: 0, score: 5, chain: 0, chainTime: 0, bestChain: 0 } };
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
  click('[aria-label="Select Llastiqe · 3 left"]');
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

test.each([true, false])('six localized actions, shortcuts and remaining uses in the kit (Story = %s)', story => {
  render(story);
  click('.rv-kit-toggle');
  const options = [...host.querySelectorAll('button[data-kit]')];
  expect(options.map(b => b.querySelector('strong').textContent)).toEqual([
    'Doreza', 'Guri', 'Llastiqe', 'Kanaçe boje', 'Fishekzjarrë', 'Flaka'
  ]);
  expect(options.map(b => b.getAttribute('aria-keyshortcuts'))).toEqual(['Z', 'X', 'C', 'G', 'Y', 'N']);
  for (const [kind, label] of [['nova', 'Fishekzjarrë'], ['flare', 'Flaka']]) {
    click('[aria-label="Select ' + label + ' · ' + player.ammo[kind] + ' left"]');
    expect(send).toHaveBeenLastCalledWith({ type: 'select', kind });
    player.selected = kind;
    render(story);
    const tag = host.querySelector('.rv-tag');
    expect(tag.getAttribute('aria-label')).toBe('Tag');
    expect(tag.textContent).toContain('Vepro');
    expect(tag.textContent).toContain(label);
    click('.rv-tag');
    expect(send.mock.calls.slice(-2)).toEqual([[{ type: 'down' }], [{ type: 'up' }]]);
    player.ammo[kind] = 0;
    render(story);
    expect(tag.getAttribute('aria-disabled')).toBe('true');
    click('.rv-kit-toggle');
    expect(host.querySelector('button[data-kit=' + kind + ']').disabled).toBe(true);
  }
});

test('a Nova gesture survives spending the last charge and permits steering after a tap without another charge', () => {
  player.selected = 'nova';
  render();
  const tag = capture('.rv-tag');
  pointer(tag, 'pointerdown');
  player.ammo.nova = 0;
  player.action = {...kits.nova, phase: 'active', pulses: 1, age: .24};
  render();
  const snapshot = arcadeHUD(state);
  expect(host.querySelector('.rv-tag-feedback').textContent).toContain('23/24');
  expect(host.querySelectorAll('.rv-tag-ring path[stroke=currentColor]')).toHaveLength(23);
  pointer(tag, 'pointermove', 3, 320, 450);
  pointer(tag, 'pointerup');
  player.action.pulses = 4;
  render();
  expect(snapshot.action.pulses).toBe(1);
  expect(host.querySelector('.rv-tag-feedback').textContent).toContain('20/24');
  pointer(tag, 'pointerdown', 4);
  pointer(tag, 'pointermove', 4, 240, 450);
  pointer(tag, 'pointerup', 4);
  player.action.pulses = novaPulses;
  render();
  expect(host.querySelector('.rv-tag-feedback').textContent).toContain('0/24');
  pointer(tag, 'pointerdown', 5);
  pointer(tag, 'pointermove', 5, 200, 250);
  pointer(tag, 'pointerup', 5);
  expect(send.mock.calls.map(([e]) => e.type)).toEqual(['down', 'aim', 'up', 'aim']);
});

test('active chain counts down, the score stays visible and the record survives expiry', () => {
  player.selected = 'flare';
  Object.assign(state.duel, { chain: 3, chainTime: 2, bestChain: 8 });
  render();
  const snapshot = arcadeHUD(state);
  const chain = host.querySelector('.rv-tag-chain');
  expect(chain.textContent).toContain('Seri ×3');
  expect(chain.textContent).toContain('2.0 s');
  expect(chain.querySelector('i').style.transform).toBe('scaleX(0.5)');
  Object.assign(state.duel, { chain: 0, chainTime: 0 });
  render();
  expect(snapshot.chain).toBe(3);
  expect(snapshot.chainTime).toBe(2);
  expect(host.querySelector('.rv-tag-chain')).toBeNull();
  expect(host.querySelector('[aria-label="Tag score 5"]')).toBeTruthy();
  click('.rv-kit-toggle');
  expect(host.querySelector('.rv-kit-record').textContent).toBe('Rekord ×8');
});

test('a tap and a later drag steer one Nova through twenty-four pulses in the campaign', () => {
  state = begin(0);
  const d = state.duel;
  const start = d.player.ammo.nova;
  expect(start).toBe(9);
  send = command => commandArcade(state, command);
  const advance = ticks => {
    for (let i = 0; i < ticks; i++) step(state, {x: 0, y: 0, sprint: false, action: false}, tick);
    render();
  };
  render();
  click('.rv-kit-toggle');
  click('button[data-kit=nova]');
  advance(1);
  const tag = capture('.rv-tag');
  pointer(tag, 'pointerdown');
  pointer(tag, 'pointerup');
  advance(18);
  expect(host.querySelector('.rv-tag-feedback').textContent).toContain('23/24');
  const yaw = d.yaw;
  pointer(tag, 'pointerdown', 6);
  pointer(tag, 'pointermove', 6, 350, 500);
  pointer(tag, 'pointerup', 6);
  advance(Math.ceil((kits.nova.wind + kits.nova.active)/tick) - 18);
  expect(d.yaw).toBeGreaterThan(yaw);
  expect(d.player.action.pulses).toBe(novaPulses);
  expect(host.querySelector('.rv-tag-feedback').textContent).toContain('0/24');
  advance(54);
  expect(d.held).toBe(false);
  expect(d.player.action).toBeNull();
  expect(d.player.ammo.nova).toBe(start - 1);
});

test('quick swap follows confirmed picks and never offers an empty or busy slot', () => {
  render(false);
  click('.rv-swap');
  expect(send).toHaveBeenLastCalledWith({type:'select',kind:'chalk'});
  player.selected = 'flare';
  render(false);
  player.selected = 'ink';
  render(false);
  click('.rv-swap');
  expect(send).toHaveBeenLastCalledWith({type:'select',kind:'flare'});
  player.ammo.flare = 0;
  render(false);
  click('.rv-swap');
  expect(send).toHaveBeenLastCalledWith({type:'select',kind:'chalk'});
  player.stun = .1;
  render(false);
  expect(host.querySelector('.rv-swap').disabled).toBe(true);
  click('.rv-kit-toggle');
  expect(host.querySelector('.rv-swap')).toBeNull();
});

test('the kit sheet releases an ongoing gesture and cannot dispatch a late pointerup', () => {
  player.selected = 'ink';
  render(false);
  const tag = capture('.rv-tag');
  pointer(tag, 'pointerdown');
  click('.rv-kit-toggle');
  expect(host.querySelector('.rv-tag')).toBeNull();
  expect(tag.releasePointerCapture).toHaveBeenCalledWith(3);
  pointer(tag, 'pointerup');
  expect(send.mock.calls.map(([e]) => e.type)).toEqual(['down','cancel']);
});

test('stowing still works with no second kit left to quick swap', () => {
  player.selected = 'pad';
  for (const item of Object.keys(player.ammo)) player.ammo[item] = 0;
  render(false);
  expect(host.querySelector('.rv-swap')).toBeNull();
  click('.rv-kit-toggle');
  click('.rv-kit-sheet header button');
  expect(send).toHaveBeenLastCalledWith({type:'select',kind:null});
});

test('contact shapes reflect the simulation result and expire on the game clock', () => {
  state.elapsed = 8;
  player.selected = 'chalk';
  for (const [result,shape] of [['blocked','block'],['hit','tag'],['miss','surface']]) {
    state.duel.last = { time:8, author:-1, material:'wall', result };
    render(false);
    expect(host.querySelector('.rv-tag-ring [data-contact]').dataset.contact).toBe(shape);
  }
  for (const override of [{ time:7 }, { author:1 }, { material:'' }, { result:'interrupted' }]) {
    state.duel.last = { time:8, author:-1, material:'wall', result:'miss', ...override };
    render(false);
    expect(host.querySelector('.rv-tag-ring [data-contact]')).toBeNull();
  }
});
