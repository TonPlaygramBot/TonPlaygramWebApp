import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, test, expect, vi } from 'vitest';
import { saveKey, step } from './campaign.mjs';
import Revolucion from './Revolucion';

const street = vi.hoisted(() => ({ draw: vi.fn(), dispose: vi.fn() }));
const playback = vi.hoisted(() => vi.fn());
vi.mock('./scene', () => ({ createStreet: async () => street }));
vi.mock('./sound', () => ({
  MarchAudio: class {
    enable() {} dispose() {} tick() {} cue() {}
    arcade(s) { if (s) for (const event of s.duel.sounds.splice(0)) playback(event); }
  }
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, now, handle;
const frames = new Map();
const last = () => street.draw.mock.calls.at(-1)[0];
const save = JSON.stringify({ completed: 2, prints: 5 });

function click(selector) {
  const control = host.querySelector(selector);
  expect(control, selector).not.toBeNull();
  act(() => control.click());
}

function key(code, type = 'keydown') {
  act(() => { window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true })); });
}

function checkTuriActions() {
  // Check the actual actionable shortcuts, including disabled fieldsets.
  const buttons = host.querySelectorAll('.rv-art button, .rv-neon button');
  expect(Array.from(buttons, button => button.getAttribute('aria-keyshortcuts')).sort())
    .toEqual(['1','2','3','4','5','6','7','8']);
  for (const button of buttons) {
    expect(button.matches(':disabled')).toBe(false);
    expect(button.closest('[hidden],[inert],[aria-hidden="true"]')).toBeNull();
  }
}

async function frame(delta = 100) {
  now += delta;
  const callbacks = Array.from(frames.values());
  frames.clear();
  await act(async () => {
    for (const callback of callbacks) await callback(now);
  });
}

beforeEach(async () => {
  handle = 0;
  now = 100;
  vi.spyOn(performance,'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', callback => {
    frames.set(++handle, callback);
    return handle;
  });
  vi.stubGlobal('cancelAnimationFrame', id => frames.delete(id));
  localStorage.setItem(saveKey, save);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<Revolucion onExit={() => {}}/>));
  await frame();
  await frame();
});

afterEach(() => {
  act(() => root.unmount());
  expect(frames.size).toBe(0);
  expect(street.dispose).toHaveBeenCalledOnce();
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  localStorage.clear();
});

test('sandbox uses the same street, pauses the whole clock and resets without changing story', async () => {
  expect(last().stage).toBe(2);
  click('.rv-modes button:nth-child(4)');
  const select = host.querySelector('.rv-setup select');
  select.value = '200';
  act(() => select.dispatchEvent(new Event('change', { bubbles:true })));
  click('.rv-primary');
  await frame();
  const state = last();
  expect(state.session.crowd.agents).toHaveLength(200);
  click('.rv-live-tools button[aria-expanded]');
  click('.rv-direct button:nth-child(4)');
  await frame();
  expect(state.session.director.event).toBe('clash');
  click('[aria-label="Pause"]');
  await frame();
  const paused = structuredClone(state);
  await frame(8000);
  // Compare both typed grids in the same realm (jsdom vs native structuredClone).
  expect(structuredClone(state)).toStrictEqual(paused);
  expect(frames.size).toBe(0);
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(state.elapsed).toBeCloseTo(paused.elapsed + .1);
  click('[aria-label="Pause"]');
  click('.rv-live-pause .rv-back');
  await frame();
  expect(last()).not.toBe(state);
  expect(last().session.director.count).toBe(0);
  expect(last().session.crowd.agents).toHaveLength(200);
  click('[aria-label="Pause"]');
  click('.rv-live-pause .rv-back:nth-last-child(2)');
  click('.rv-modes button:first-child');
  click('.rv-primary');
  await frame();
  expect(last().session).toBeNull();
  expect(last().stage).toBe(2);
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('winning the police shift shows its own result without storing a chapter win', async () => {
  const write = vi.spyOn(Storage.prototype, 'setItem');
  click('.rv-modes button:nth-child(3)');
  click('.rv-primary');
  await frame();
  const s = last(), u = s.session;
  for (let i = 0; i < 7200 && !s.outcome; i++) {
    const buddy = u.escort.id >= 0;
    step(s, {
      x: -(u.target.x - s.player.x)*.82, y:(u.target.z - s.player.z)*.82,
      action: u.near && !buddy, guard: u.near && buddy, sprint: !u.near
    }, 1/60);
  }
  await frame();
  expect(host.querySelector('.rv-live-pause h2').textContent).toBe('Safe passage');
  expect(write).not.toHaveBeenCalled();
});

test('story pause drops buffered buttons and cancels an Ink hold without spending a bubble', async () => {
  click('.rv-primary');
  await frame();
  const s = last(), p = s.duel.player;
  const initial = p.ammo.ink;
  click('.rv-kit-toggle');
  click('button[data-kit=ink]');
  await frame();
  expect(p.selected).toBe('ink');
  checkTuriActions();
  expect(host.querySelector('.rv-tag-ring')).toBeTruthy();
  key('Enter');
  key('KeyR');
  await frame(1); // Neither command has reached a fixed tick yet.
  expect(s.duel.commands.map(command => command.type)).toEqual(['down', 'guardOn']);
  click('[aria-label="Pause"]');
  expect(s.duel.commands).toHaveLength(0);
  click('.rv-pause-actions .rv-primary');
  await frame();
  expect(s.duel.held || s.duel.defending).toBe(false);
  expect(p.action).toBeNull();
  key('Enter');
  for (let i = 0; i < 4; i++) await frame();
  expect(p.action.phase).toBe('wind');
  expect(p.action.charge).toBeGreaterThan(0);
  expect(host.querySelectorAll('.rv-art button:disabled, .rv-neon button:disabled')).toHaveLength(8);
  key('Escape');
  key('Enter', 'keyup');
  await frame(6000);
  expect(s.duel.held).toBe(false);
  expect(p.action).toBeNull();
  expect(host.querySelector('.rv-tag')).toBeNull();
  click('.rv-pause-actions .rv-primary');
  await frame();
  expect(p.ammo.ink).toBe(initial);
  expect(s.duel.shots).toHaveLength(0);
  expect(playback).not.toHaveBeenCalled();
  key('KeyT');
  await frame();
  expect(p.selected).toBeNull();
  expect(host.querySelector('.rv-neon')).toBeTruthy();
  expect(host.querySelector('.rv-art')).toBeTruthy();
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('a short tag press survives a sub-tick frame and sends its result to audio once', async () => {
  click('.rv-modes button:nth-child(4)');
  const practice = host.querySelector('.rv-practice select');
  practice.value = 'contact';
  act(() => practice.dispatchEvent(new Event('change', { bubbles: true })));
  click('.rv-primary');
  await frame();
  key('KeyZ');
  await frame();
  const s = last();
  click('.rv-tag');
  await frame(2);
  expect(s.duel.player.action).toBeNull();
  for (let i = 0; i < 10; i++) await frame(125);
  const playerSounds = () => playback.mock.calls.filter(([e]) => e.author === -1);
  expect(playerSounds()).toHaveLength(1);
  expect(playerSounds()[0][0]).toMatchObject({ kind: 'pad', material: 'body', target: s.duel.partner });
  expect(s.duel.score).toBe(1);
  expect(s.duel.sounds).toHaveLength(0);
  click('[aria-label="Pause"]');
  await frame(2000);
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(playerSounds()).toHaveLength(1);
});

test('equipped session dodge, camera transitions and changing sides use distinct input state', async () => {
  click('.rv-modes button:nth-child(2)');
  click('.rv-primary');
  await frame();
  const old = last();
  key('KeyC');
  await frame();
  expect(old.duel.player.selected).toBe('ink');
  key('KeyQ');
  await frame();
  expect(old.session.dash).toBeGreaterThan(0);
  expect(old.duel.player.dash).toBe(old.session.dash);
  for (let i = 0; i < 3; i++) await frame();
  key('Enter');
  await frame();
  expect(old.duel.held).toBe(true);
  for (const kind of ['first', 'orbit', 'overview', 'spectator', 'follow']) {
    key('KeyV');
    await frame();
    expect(old.session.camera.kind).toBe(kind);
    expect(old.duel.held).toBe(false);
    expect(old.duel.player.action).toBeNull();
    expect(!!host.querySelector('.rv-tag')).toBe(!['overview', 'spectator'].includes(kind));
  }
  key('Enter', 'keyup');
  key('KeyR');
  key('Enter');
  click('[aria-label="Pause"]');
  click('.rv-live-pause .rv-back:nth-last-child(2)');
  click('.rv-modes button:nth-child(3)');
  click('.rv-primary');
  await frame();
  const police = last();
  expect(police.session.police).toBe(true);
  expect(police.duel).not.toBe(old.duel);
  expect(police.duel.player.selected).toBeNull();
  expect(police.duel.commands).toHaveLength(0);
  expect(police.duel.defending || police.duel.held || police.session.guard).toBe(false);
  click('.rv-kit-toggle');
  expect(host.querySelector('.rv-kit-sheet')).toBeTruthy();
  expect(host.querySelector('.rv-original')).toBeNull();
  expect(host.querySelector('.rv-art, .rv-neon, .rv-cheer, .rv-gear')).toBeNull();
  key('Digit1');
  key('Digit6');
  await frame();
  expect(police.art).toBeNull();
  expect(police.neon.age).toBe(-1);
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('the bonus keeps its street-art controls and ignores kit shortcuts', async () => {
  click('.rv-bonus-tab');
  click('.rv-primary');
  await frame();
  key('KeyZ');
  key('Enter');
  await frame();
  expect(last().civic).toBeTruthy();
  expect(last().duel.player.selected).toBeNull();
  expect(host.querySelector('.rv-arcade')).toBeNull();
  expect(host.querySelectorAll('.rv-art button')).toHaveLength(3);
  expect(host.querySelector('.rv-neon, .rv-cheer, .rv-gear')).toBeNull();
});

test.each([['.rv-tag', 'held'], ['.rv-tag-guard', 'defending']])(
  'pausing during %s capture leaves no command queued for resume', async (selector, latch) => {
  click('.rv-primary');
  await frame();
  key('KeyC');
  await frame();
  const s = last();
  const tag = host.querySelector(selector);
  tag.setPointerCapture = vi.fn();
  const drag = new MouseEvent('pointerdown', { bubbles: true, cancelable: true });
  Object.defineProperty(drag, 'pointerId', { value: 33 });
  act(() => tag.dispatchEvent(drag));
  await frame();
  expect(s.duel[latch]).toBe(true);
  click('[aria-label="Pause"]');
  expect(s.duel[latch]).toBe(false);
  expect(s.duel.player.action).toBeNull();
  expect(s.duel.commands).toHaveLength(0);
  click('.rv-pause-actions .rv-primary');
  await frame();
  expect(s.duel[latch]).toBe(false);
  expect(s.duel.player.guard).toBe(0);
});

const turiModes = [['Story', 1], ['Free Protest', 2], ['Turi Sandbox', 4]];
const walks = turiModes.slice(1);

async function launchMode(mode) {
  click('.rv-modes button:nth-child(' + mode + ')');
  click('.rv-primary');
  await frame();
  return last();
}

test.each(turiModes)('%s switches from Kit to a paint combo, back to Kit and then to an egg', async (_, mode) => {
  const s = await launchMode(mode);
  checkTuriActions();
  click('.rv-kit-toggle');
  click('button[data-kit=pad]');
  await frame();
  expect(s.duel.player.selected).toBe('pad');
  checkTuriActions();

  click('.rv-neon [aria-label="Laser"]');
  await frame();
  expect(s.duel.player.selected).toBeNull();
  expect(s.neon.age).toBeGreaterThan(0);
  for (let i = 0; i < 6; i++) await frame();
  click('.rv-neon [aria-label="Paintball"]');
  for (let i = 0; i < 4; i++) await frame();
  expect(s.neon.linked).toBe(true);
  expect(s.neon.marks).toHaveLength(1);
  expect(s.boost).toBeGreaterThan(0);
  for (let i = 0; i < 10; i++) await frame();
  expect(s.neon.slingAge).toBe(-1);

  key('KeyC');
  await frame();
  expect(s.duel.player.selected).toBe('ink');
  key('Digit1');
  key('Digit1', 'keyup');
  await frame();
  expect(s.duel.player.selected).toBeNull();
  expect(s.art?.kind).toBe('egg');
  expect(s.neon.marks).toHaveLength(1);
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('the Kit sheet shares Turi’s pickups and can swap an idle tag item for flour', async () => {
  const s = await launchMode(2);
  key('KeyC');
  await frame();
  expect(s.duel.player.selected).toBe('ink');
  click('.rv-kit-toggle');
  expect(host.querySelectorAll('.rv-original-actions button')).toHaveLength(8);
  expect(host.querySelectorAll('.rv-original li')).toHaveLength(s.gearPickups.length + 1);
  const vest = s.gearPickups.find(pickup => pickup.id === 'vest');
  Object.assign(s.player, { x: vest.x, z: vest.z });
  await frame();
  expect(host.querySelector('.rv-original li[data-on=true]')?.textContent).toContain('armor');
  click('.rv-original-actions [aria-keyshortcuts="8"]');
  await frame();
  expect(s.duel.player.selected).toBeNull();
  expect(s.art?.kind).toBe('flour');
  expect(host.querySelector('.rv-kit-sheet')).toBeNull();
  expect(s.equipped.vest).toBe(true);
});

test.each(walks)('%s exchanges Kit and rally ball with both the touch button and F', async (_, mode) => {
  const s = await launchMode(mode);
  const item = s.session.item;
  expect(item.phase).toBe('loose');
  key('KeyX');
  await frame();
  expect(s.duel.player.selected).toBe('chalk');
  click('.rv-live-items button');
  await frame();
  expect(s.duel.player.selected).toBeNull();
  expect(item.phase).toBe('packed');

  key('KeyZ');
  await frame();
  expect(s.duel.player.selected).toBe('pad');
  key('KeyF');
  key('KeyF', 'keyup');
  await frame();
  expect(s.duel.player.selected).toBeNull();
  expect(item.phase).toBe('equipped');
  key('KeyG');
  await frame();
  expect(s.duel.player.selected).toBe('bloom');
  expect(item.phase).toBe('packed');
  expect(item.score).toBe(0);
});

test.each(walks)('%s displays collected gear alongside Kit and lets Turi start Cheer', async (_, mode) => {
  const s = await launchMode(mode);
  expect(host.querySelectorAll('.rv-gear .rv-gear-item')).toHaveLength(5);
  expect(host.querySelector('.rv-cheer')).toBeNull();
  key('KeyZ');
  await frame();
  const vest = s.gearPickups.find(pickup => pickup.id === 'vest');
  Object.assign(s.player, { x: vest.x, z: vest.z });
  await frame();
  expect(host.querySelectorAll('.rv-gear [data-equipped=true]')).toHaveLength(1);
  expect(s.equipped.vest).toBe(true);
  expect(s.duel.player.selected).toBe('pad');

  Object.assign(s.player, { x: s.cheer.x, z: s.cheer.z });
  await frame();
  expect(s.cheer.taken).toBe(true);
  expect(host.querySelector('.rv-cheer')?.disabled).toBe(false);
  if (mode === 2) click('.rv-cheer');
  else key('KeyB');
  await frame();
  expect(s.duel.player.selected).toBeNull();
  expect(s.cheer.age).toBeGreaterThan(0);
  expect(s.cheer.usedAt).toBe(s.session.rounds);
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('a live walk opened from Bonus restores the whole equipment sheet and waits for free hands', async () => {
  click('.rv-bonus-tab');
  await frame();
  const s = await launchMode(2);
  expect(s.civic).toBeFalsy();
  checkTuriActions();
  click('.rv-kit-toggle');
  expect(host.querySelectorAll('.rv-original-actions button')).toHaveLength(8);
  click('.rv-original-actions [aria-keyshortcuts="1"]');
  await frame();
  expect(s.art?.kind).toBe('egg');
  expect(host.querySelector('.rv-live-items button')?.disabled).toBe(true);
  key('KeyF');
  await frame();
  expect(s.session.item.phase).toBe('loose');
  for (let i = 0; i < 35; i++) await frame();
  expect(host.querySelector('.rv-live-items button')?.disabled).toBe(false);
});
