import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, test, expect, vi } from 'vitest';
import { saveKey, step } from './campaign.mjs';
import Revolucion from './Revolucion';
import { relayStops } from './cityRelay.mjs';
import { toLocal } from './cityWalk.mjs';
import { kitReadyAge } from './equipmentDrops.mjs';
import { readFnshGifts } from './fnshGifts.mjs';
import { beginCustody } from './custody.mjs';
import { requestRescue } from './fieldRescue.mjs';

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

function key(code, type = 'keydown', options = {}) {
  act(() => { window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true, ...options })); });
}

function showFullDeck() {
  click('.rv-kit-toggle');
  click('.rv-deck-option input');
  click('[aria-label="Close kit"]');
  expect(host.querySelector('.rv').dataset.simple).toBe('false');
}

function checkTuriActions() {
  // Check the actual actionable shortcuts, including disabled fieldsets.
  const buttons = host.querySelectorAll('.rv-art button, .rv-neon button');
  expect(Array.from(buttons, button => button.getAttribute('aria-keyshortcuts')).sort())
    .toEqual(['3','4','5','6','7']);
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

function change(select, value) {
  select.value = value;
  act(() => select.dispatchEvent(new Event('change', { bubbles: true })));
}

async function launchFree() {
  click('.rv-brief .rv-primary');
  await frame();
  const s = last();
  expect(s.session.mode).toBe('free');
  return s;
}

test('a confirmed arrest plays to the van, can pause or skip, and resumes outside with no stuck control',async()=>{
  const s=await launchFree();
  const officer=s.session.crowd.agents[0];
  beginCustody(s,officer,s.player);
  s.outcome='arrested';
  await frame();
  expect(host.querySelector('.rv-custody strong')?.textContent).toBe('Turi u arrestua');
  expect(host.querySelector('.rv-resist,.rv-kit-toggle,.rv-live-pause')).toBeNull();
  const distance=s.player.custodyPose.step;
  click('.rv-custody [aria-label="Pause"]');
  await frame(3000);
  expect(s.player.custodyPose.step).toBe(distance);
  click('.rv-live-pause .rv-primary');
  for(let i=0;i<10;i++) await frame();
  expect(s.player.custodyPose.step).toBeGreaterThan(distance);
  click('.rv-custody .rv-back');
  expect(host.querySelector('.rv-live-pause h2').textContent).toContain('Turi u arrestua');
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(s.player.custodyPose).toBeNull();
  expect(officer.boarding).toBe(0);
  expect(s.tour.walking).toBe(true);
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('Free Protest uses the same street, pauses the whole clock and resets without changing story', async () => {
  click('.rv-start-settings summary');
  const start = host.querySelector('.rv-district-choice select');
  expect(start.selectedOptions[0].textContent).toBe('Piramida');
  const select = host.querySelector('.rv-setup select');
  expect(select.value).toBe('100');
  expect(Array.from(select.options, o => o.value)).toEqual(['30','60','100']);
  const [, weather, hour] = host.querySelectorAll('.rv-setup select');
  change(select, '60');
  expect(select.value).toBe('60');
  change(select, '100');
  change(weather, 'rain');
  change(hour, 'night');
  const state = await launchFree();
  expect(state.tour.district).toBe(1);
  expect(state.session.crowd.agents).toHaveLength(100);
  expect(state.session).toMatchObject({ weather: 'rain', hour: 'night' });
  expect(host.querySelector('.rv-direct')).toBeNull();
  // Let the live director choose the next event when the gathering ends.
  state.session.director.age = state.session.director.duration;
  state.session.tension = 90;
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
  expect(last().session.crowd.agents).toHaveLength(100);
  click('[aria-label="Pause"]');
  click('.rv-live-pause .rv-back:nth-last-child(2)');
  expect(host.querySelector('.rv-brief').dataset.mode).toBe('free');
  const next = await launchFree();
  expect(next.session.crowd.agents).toHaveLength(100);
  expect(next.session.config).toMatchObject({ weather: 'rain', hour: 'night' });
  expect(localStorage.getItem(saveKey)).toBe(save);
});

function placeFnshKit(s, spray) {
  const kit = s.session.crowd.kit;
  kit.drops.push({
    id: ++kit.next, x: s.player.x, z: s.player.z, yaw: 0, age: kitReadyAge, spray
  });
}

test('FNSH pickups add only new gifts to the pause collection and persist across Free Protest restarts', async () => {
  const s = await launchFree();
  const collected = () => Array.from(host.querySelectorAll('.rv-fnsh-gifts [data-owned="true"] img'),
    image => image.getAttribute('src').split('/').pop());
  placeFnshKit(s, false);
  await frame();
  expect(s.session.crowd.kit.pickup).toBeNull();
  expect(readFnshGifts().owned).toEqual(['shield', 'baton']);
  expect(host.textContent).toContain('My NFTs · +2');
  click('[aria-label="Pause"]');
  expect(collected()).toEqual(['fnsh-shield.svg', 'fnsh-baton.svg']);
  expect(host.querySelector('.rv-fnsh-gifts strong').textContent).toContain('2/3');
  click('.rv-live-pause .rv-primary');
  placeFnshKit(s, true);
  await frame();
  expect(host.textContent).toContain('My NFTs · +1');
  expect(readFnshGifts().owned).toEqual(['shield', 'baton', 'spray']);
  placeFnshKit(s, true);
  await frame();
  expect(host.textContent).toContain('I ke në koleksion');
  click('[aria-label="Pause"]');
  click('.rv-live-pause .rv-back');
  await frame();
  expect(last()).not.toBe(s);
  click('[aria-label="Pause"]');
  expect(collected()).toEqual(['fnsh-shield.svg', 'fnsh-baton.svg', 'fnsh-spray.svg']);
  expect(host.querySelector('.rv-fnsh-gifts strong').textContent).toContain('3/3');
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('FNSH pickups with blocked writes remain visible for this game and warn the player', async () => {
  const s = await launchFree();
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable'); });
  placeFnshKit(s, true);
  await frame();
  expect(readFnshGifts().owned).toEqual([]);
  expect(host.textContent).toContain('Ruajtur vetëm për këtë lojë');
  click('[aria-label="Pause"]');
  expect(host.querySelectorAll('.rv-fnsh-gifts [data-owned="true"]')).toHaveLength(3);
  expect(host.querySelector('.rv-fnsh-gifts').textContent).toContain('Ruajtja është bllokuar');
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('the first visible action starts play without opening setup and the HUD starts compact', async () => {
  expect(host.querySelector('.rv-start-settings').open).toBe(false);
  expect(host.querySelector('.rv-primary').closest('details')).toBeNull();
  expect(host.querySelector('.rv-relay-entry').closest('details')).toBeNull();
  expect(host.querySelector('.rv-truck-open').closest('details').open).toBe(false);
  const s = await launchFree();
  expect(s.session.config).toMatchObject({ district: 1, count: 100 });
  expect(host.querySelector('.rv-stats-toggle').getAttribute('aria-expanded')).toBe('false');
  expect(host.querySelector('.rv-live-hint').textContent).toMatch(/Ndiq shigjetën|Bashko/);
  expect(host.querySelector('.rv-stick')).not.toBeNull();
  expect(host.querySelector('.rv-live-tools .rv-water-levels')).toBeNull();
  click('.rv-stats-toggle');
  expect(host.querySelector('.rv-live-tools .rv-water-levels')).not.toBeNull();
  expect(host.querySelector('.rv-live-score').textContent).toContain('Pasime');
  click('.rv-kit-toggle');
  expect(host.querySelector('.rv-view-drag')).toBeTruthy();
  expect(host.querySelector('.rv-kit-sheet')).toBeTruthy();
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('pagehide during movement parks the clock and clears held keys on resume', async () => {
  const state = await launchFree();
  key('KeyW');
  await frame();
  act(() => window.dispatchEvent(new Event('pagehide')));
  const { elapsed, player: {vz} } = state;
  expect(vz).toBeLessThan(-1);
  await frame(6000);
  expect(state.elapsed).toBe(elapsed);
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(state.elapsed).toBeCloseTo(elapsed + .1);
  // Let existing momentum decay exactly as it does after keyup.
  expect(state.player.vz).toBeCloseTo(vz * Math.exp(-12 * .1));
});

test('context loss and retry replace the renderer once and restore the same walk paused', async () => {
  const state = await launchFree();
  key('KeyW');
  await frame();
  const elapsed = state.elapsed;
  const canvas = document.createElement('canvas');
  host.querySelector('.rv-world').append(canvas);
  act(() => canvas.dispatchEvent(new Event('webglcontextlost')));
  click('[role="alert"] .rv-primary');
  expect(street.dispose).toHaveBeenCalledOnce();
  street.dispose.mockClear(); // afterEach verifies disposal of the replacement.
  await frame(2500);
  await frame();
  expect(last()).toBe(state);
  expect(state.elapsed).toBe(elapsed);
  expect(localStorage.getItem(saveKey)).toBe(save);
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(last()).toBe(state);
  expect(state.elapsed).toBeCloseTo(elapsed + .1);
});

test('changing resolution redraws the same paused street without advancing or restarting it', async () => {
  const state = await launchFree();
  expect(street.draw.mock.calls.at(-1)[5]).toBe('auto');
  click('[aria-label="Pause"]');
  await frame();
  const time = state.elapsed;
  click('input[name="sharp"]');
  await frame();
  expect(last()).toBe(state);
  expect(street.draw.mock.calls.at(-1)[5]).toBe('sharp');
  expect(state.elapsed).toBe(time);
  expect(frames.size).toBe(0);
  expect(street.dispose).not.toHaveBeenCalled();
  act(() => window.dispatchEvent(new Event('resize')));
  expect(street.draw.mock.calls.at(-1)[5]).toBe('sharp');
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(last()).toBe(state);
  expect(street.draw.mock.calls.at(-1)[5]).toBe('sharp');
  expect(state.elapsed).toBeGreaterThan(time);
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('only Turi is playable and an arrest can be resisted without writing campaign progress', async () => {
  const write = vi.spyOn(Storage.prototype, 'setItem');
  expect(host.querySelector('.rv-brief h2').textContent).toBe('Tubim i lirë');
  expect(host.querySelector('.rv-brief .rv-primary').textContent).toContain('Luaj tani');
  expect(host.querySelector('.rv-modes, .rv-practice, .rv-bonus-tab')).toBeNull();
  expect(host.querySelector('.rv-brief').textContent).not.toMatch(/Sandbox|Story|Career|Police Mode/);
  expect(host.querySelector('.rv-setup').textContent).not.toMatch(/Police|NPC/);
  expect(host.querySelector('.rv-roster').textContent).toContain('Protestues');
  click('.rv-primary');
  await frame();
  const s = last(), a = s.session.crowd.agents[0];
  Object.assign(s.player, { x: a.x, z: a.z + .8 });
  step(s, {x:0, y:0, action:true}, 1/60);
  await frame();
  const resist = host.querySelector('.rv-resist');
  expect(resist).toBeTruthy();
  resist.setPointerCapture = vi.fn();
  const touch = type => act(() => {
    const e = new MouseEvent(type, {bubbles:true, cancelable:true});
    Object.defineProperty(e, 'pointerId', {value:42});
    resist.dispatchEvent(e);
  });
  touch('pointerdown');
  touch('pointercancel');
  await frame();
  expect(s.contact.resistance).toBe(0);
  touch('pointerdown');
  await frame();
  expect(resist.setPointerCapture).toHaveBeenCalledWith(42);
  expect(s.contact.resistance).toBeGreaterThan(0);
  click('[aria-label="Pause"]');
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(s.resistHeld).toBe(false);
  key('KeyH');
  for (let i = 0; i < 12; i++) await frame();
  key('KeyH','keyup');
  expect(s.contact.respite).toBeGreaterThan(0);
  expect(host.querySelector('.rv-resist')).toBeNull();
  expect(host.querySelector('.rv-released')).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
});

test('Free Protest pause drops buffered buttons and cancels a held action without spending a pebble', async () => {
  click('.rv-primary');
  await frame();
  const s = last(), p = s.duel.player;
  const initial = p.ammo.ink;
  showFullDeck();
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
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(s.duel.held || s.duel.defending).toBe(false);
  expect(p.action).toBeNull();
  key('Enter');
  for (let i = 0; i < 4; i++) await frame();
  expect(p.action.phase).toBe('wind');
  expect(p.action.charge).toBeGreaterThan(0);
  expect(host.querySelectorAll('.rv-art button:disabled, .rv-neon button:disabled')).toHaveLength(5);
  key('Escape');
  key('Enter', 'keyup');
  await frame(6000);
  expect(s.duel.held).toBe(false);
  expect(p.action).toBeNull();
  expect(host.querySelector('.rv-tag')).toBeNull();
  click('.rv-live-pause .rv-primary');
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
  const s = await launchFree();
  expect(host.querySelector('.rv-city-toggle')).toBeTruthy();
  // Pin one member of the live cast for a repeatable contact. Input,
  // collision, scoring and audio still run through the normal frame loop.
  const partner = s.session.crowd.agents.find(a => a.faction === 'police');
  s.duel.partner = partner.id;
  s.duel.practice = 'contact';
  key('KeyZ');
  await frame();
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

test('equipped session dodge, camera transitions and restarting a walk use distinct input state', async () => {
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
  click('.rv-primary');
  await frame();
  const fresh = last();
  expect(fresh.session.mode).toBe('free');
  expect(fresh.session).not.toHaveProperty('police');
  expect(fresh.duel).not.toBe(old.duel);
  expect(fresh.duel.player.selected).toBeNull();
  expect(fresh.duel.commands).toHaveLength(0);
  expect(fresh.duel.defending || fresh.duel.held || fresh.session.guard).toBe(false);
  click('.rv-kit-toggle');
  expect(host.querySelector('.rv-kit-sheet')).toBeTruthy();
  expect(host.querySelectorAll('.rv-original-actions button')).toHaveLength(5);
  expect(fresh.art).toBeNull();
  expect(fresh.neon.age).toBe(-1);
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('retired actions stay absent from quick controls, Kit and both number rows', async () => {
  const s = await launchFree();
  showFullDeck();
  checkTuriActions();
  click('.rv-kit-toggle');
  const items = host.querySelectorAll('.rv-original-actions button');
  expect(Array.from(items, b => b.getAttribute('aria-keyshortcuts')))
    .toEqual(['Shift+3', 'Shift+4', 'Shift+5', '6', '7']);
  expect(host.querySelector('.rv-kit-sheet').textContent).not.toMatch(/egg|tomato|flour/i);
  click('button[data-kit=ink]');
  await frame();
  for (const row of ['Digit','Numpad']) {
    for (const number of [1, 2, 8]) {
      key(row + number);
      key(row + number, 'keyup');
      await frame();
      expect(s.art).toBeNull();
      expect(s.duel.player.selected).toBe('ink');
    }
  }
  expect(playback).not.toHaveBeenCalled();
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test.each([['.rv-tag', s => s.duel.held], ['.rv-guard', s => s.duel.player.guard > 0]])(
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
  expect(latch(s)).toBe(true);
  click('[aria-label="Pause"]');
  expect(latch(s)).toBe(false);
  expect(s.duel.player.action).toBeNull();
  expect(s.duel.commands).toHaveLength(0);
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(latch(s)).toBe(false);
  expect(s.session.guard).toBe(false);
  expect(s.duel.player.guard).toBe(0);
});

test('Free Protest switches from Kit to a pebble combo, scores on Tag contact and returns to art', async () => {
  const s = await launchFree();
  showFullDeck();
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
  click('.rv-neon [aria-label="Llastiqe"]');
  await frame();
  expect(s.duel.player.selected).toBe('ink');
  expect(s.neon.linkedAt).toBe(0);
  expect(s.boost).toBe(0);
  expect(host.querySelector('.rv-tag-ring')).toBeTruthy();
  const camera = s.session?.camera ?? s.duel;
  camera.pitch = -.65;
  key('Enter');
  for (let i = 0; i < 3; i++) await frame();
  expect(s.duel.player.ammo.ink).toBe(16);
  expect(s.boost).toBe(0);
  key('Enter','keyup');
  for (let i = 0; i < 3; i++) await frame();
  expect(s.duel.player.ammo.ink).toBe(15);
  expect(s.duel.effects.some(e => e.pebble && e.author === -1)).toBe(true);
  expect(s.duel.effects.some(e => e.paint)).toBe(false);
  expect(s.boost).toBeGreaterThan(0);
  for (let i = 0; i < 10; i++) await frame();
  expect(s.neon.usedAt).toBe(0);

  key('KeyC');
  await frame();
  expect(s.duel.player.selected).toBe('ink');
  key('Digit3', 'keydown', { shiftKey: true });
  key('Digit3', 'keyup');
  await frame();
  expect(s.duel.player.selected).toBeNull();
  expect(s.art?.kind).toBe('stone');
  expect(s.duel.player.ammo.ink).toBe(15);
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('Digit 7 and the Llastiqe Kit shortcut equip the same pebble inventory without starting a tag', async () => {
  const s = await launchFree();
  key('Digit7');
  key('Digit7','keyup');
  await frame();
  expect(s.duel.player.selected).toBe('ink');
  expect(s.view.held).toBeUndefined();
  key('KeyT');
  await frame();
  click('.rv-kit-toggle');
  expect(host.textContent).not.toContain('Paintball');
  expect(host.querySelector('.rv-original-actions [aria-keyshortcuts="7"]').textContent).toContain('Llastiqe');
  click('.rv-original-actions [aria-keyshortcuts="7"]');
  await frame();
  expect(s.duel.player.selected).toBe('ink');
  expect(s.duel.player.ammo.ink).toBe(16);
  expect(s.duel.engaged).toBe(false);
  expect(host.querySelector('.rv-kit-sheet')).toBeNull();
  expect(host.querySelector('.rv-tag')).toBeTruthy();
});

test('the Kit sheet shares Turi’s pickups and can swap an idle tag item for the glass exhibit', async () => {
  const s = await launchFree();
  key('KeyC');
  await frame();
  expect(s.duel.player.selected).toBe('ink');
  click('.rv-kit-toggle');
  click('.rv-archive summary');
  expect(host.querySelectorAll('.rv-original-actions button')).toHaveLength(5);
  expect(host.querySelectorAll('.rv-original li')).toHaveLength(s.gearPickups.length + 2);
  expect(host.querySelector('.rv-original ul').textContent).toContain('Builder’s glove');
  const vest = s.gearPickups.find(pickup => pickup.id === 'vest');
  Object.assign(s.player, { x: vest.x, z: vest.z });
  await frame();
  // Pickups and the archive update continuously while walking.
  expect(s.equipped.vest).toBe(true);
  expect(host.querySelector('.rv-original li[data-on=true]')?.textContent).toContain('armor');
  click('[aria-label="Close kit"]');
  await frame();
  click('.rv-kit-toggle');
  click('.rv-archive summary');
  expect(host.querySelector('.rv-original li[data-on=true]')?.textContent).toContain('armor');
  click('.rv-original-actions [aria-keyshortcuts="Shift+4"]');
  await frame();
  expect(s.duel.player.selected).toBeNull();
  expect(s.art?.kind).toBe('flame');
  expect(host.querySelector('.rv-kit-sheet')).toBeNull();
  expect(s.equipped.vest).toBe(true);
});

test('Free Protest exchanges Kit and rally ball with both the touch button and F', async () => {
  const s = await launchFree();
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

test.each(['touch', 'keyboard'])('Free Protest displays collected gear alongside Kit and starts Cheer via %s', async input => {
  const s = await launchFree();
  showFullDeck();
  expect(host.querySelectorAll('.rv-gear .rv-gear-item')).toHaveLength(0);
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
  if (input === 'touch') click('.rv-cheer');
  else key('KeyB');
  await frame();
  expect(s.duel.player.selected).toBeNull();
  expect(s.cheer.age).toBeGreaterThan(0);
  expect(s.cheer.usedAt).toBe(s.session.rounds);
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('leaving the gallery restores the whole equipment sheet and waits for free hands', async () => {
  click('.rv-start-settings summary');
  click('.rv-truck-open');
  await frame();
  expect(host.querySelector('.rv-truck-preview')).toBeTruthy();
  click('.rv-preview-back');
  const s = await launchFree();
  expect(s.civic).toBeFalsy();
  showFullDeck();
  checkTuriActions();
  click('.rv-kit-toggle');
  expect(host.querySelectorAll('.rv-original-actions button')).toHaveLength(5);
  click('.rv-original-actions [aria-keyshortcuts="Shift+3"]');
  await frame();
  expect(s.art?.kind).toBe('stone');
  expect(host.querySelector('.rv-live-items button')?.disabled).toBe(true);
  key('KeyF');
  await frame();
  expect(s.session.item.phase).toBe('loose');
  for (let i = 0; i < 37; i++) await frame();
  expect(host.querySelector('.rv-live-items button')?.disabled).toBe(false);
});

test('Free Protest walks to another gathering, joins it and restarts at the selected district', async () => {
  const start = host.querySelector('.rv-district-choice select');
  change(start, '3');
  click('.rv-primary');
  await frame();
  const s = last(), u = s.session;
  showFullDeck();
  expect(s.tour.district).toBe(3);
  expect(host.querySelector('.rv-city-toggle').textContent).toContain('Teatri');
  // Complete this gathering using the same moving objective as the live HUD.
  for (let i = 0; i < 1200 && u.rounds < 2; i++) {
    step(s, { x: u.target.x - s.player.x, y: s.player.z - u.target.z, action: u.near, sprint: !u.near }, 1/60);
  }
  await frame();
  click('.rv-city-toggle');
  expect(host.querySelector('[data-district="3"] [aria-label="Completed"]')).toBeTruthy();
  click('[data-district="0"]');
  expect(s.tour).toMatchObject({ walking: false, guided:true, destination: 0, district: 3 });
  expect(s.session).toBe(u);
  expect(host.querySelector('.rv-city-compass')).toBeTruthy();
  expect(host.querySelector('.rv-quick')).toBeTruthy();
  expect(host.querySelector('.rv-sprint')).toBeTruthy();
  const streetName=host.querySelector('.rv-live-score strong').textContent;
  click('[aria-label="Pause"]');
  expect(host.querySelector('.rv-live-pause h2').textContent).toBe(streetName);
  expect(host.querySelector('.rv-live-pause').textContent).toContain('Shëndet '+Math.ceil(s.duel.player.health));
  const paused = { ...s.player };
  await frame(1000);
  expect(s.player).toEqual(paused);
  click('.rv-live-pause .rv-primary');
  // Walk the actual route on the simulated pavement without moving the spawn.
  for (let i = 0; i < 2600 && s.tour.district !== 0; i++) {
    const bearing = s.tour.next.yaw - u.camera.yaw;
    step(s, { x: Math.sin(bearing), y: Math.cos(bearing), sprint: true }, 1/60);
  }
  await frame();
  expect(host.querySelector('.rv-city-toggle').textContent).toContain('Skënderbej');
  expect(host.querySelector('.rv-city-join, .rv-city-compass')).toBeNull();
  expect(s.session.camera).toBe(u.camera);
  expect(s.tour).toMatchObject({ walking: false, district: 0, completed: [3] });
  expect(s.session.rounds).toBe(0);
  expect(s.tour.rounds[3]).toBe(2);
  checkTuriActions();
  click('[aria-label="Pause"]');
  click('.rv-live-pause .rv-back');
  await frame();
  expect(last().tour).toMatchObject({ walking: false, district: 3, completed: [] });
  expect(last().session.rounds).toBe(0);
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('Turi can walk out without Districts, stamp the passing car, pause and resist a patrol', async () => {
  click('.rv-primary');
  await frame();
  const s = last();
  key('KeyS');
  for (let i=0; i<11; i++) await frame();
  key('KeyS', 'keyup');
  expect(s.tour.walking).toBe(true);
  expect(host.querySelector('.rv-city-sheet')).toBeNull();
  const traffic = s.tour.traffic;
  for (let i=0; i<65 && !host.querySelector('.rv-stamp'); i++) await frame();
  expect(traffic.car.kind).toBe('lancia');
  click('.rv-stamp');
  await frame();
  expect(traffic.car.colour).toBe(1);
  click('[aria-label="Pause"]');
  const snapshot = structuredClone(traffic);
  await frame(6000);
  expect(structuredClone(traffic)).toEqual(snapshot);
  click('.rv-live-pause .rv-primary');
  for (let i=0; i<5; i++) await frame();
  key('KeyF');
  await frame();
  key('KeyF','keyup');
  for (let i=0; i<5; i++) await frame();
  click('.rv-stamp');
  await frame();
  expect(traffic.completed).toBe(1);
  expect(s.boost).toBeGreaterThan(3);
  expect(host.querySelector('.rv-traffic').textContent).toContain('Sfida u krye');
  for (let i=0; i<170 && !s.contact.risk; i++) await frame();
  await frame();
  expect(traffic.car.phase).toBe('pursuit');
  expect(traffic.crew.some(a=>a.visible)).toBe(true);
  expect(host.querySelector('.rv-contact').textContent).toMatch(/Shqiponjat|Operacionalja/);
  expect(host.querySelector('.rv-resist')).toBeTruthy();
  expect(host.querySelector('.rv-stamp')).toBeNull();
  key('KeyH');
  for (let i=0; i<12; i++) await frame();
  key('KeyH','keyup');
  expect(s.contact.respite).toBeGreaterThan(0);
  expect(s.outcome).toBe('');
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('Free Protest quick row selects the action, with the original festival activity still separate', async () => {
  const s=await launchFree();
  showFullDeck();
  for (const [digit,kind] of [['3','chalk'],['4','flare'],['5','nova']]) {
    click('.rv-art [aria-keyshortcuts="'+digit+'"]');
    await frame();
    expect(s.duel.player.selected).toBe(kind);
    expect(s.art).toBeNull();
    expect(host.querySelector('.rv-tag').textContent).toContain('Vepro');
  }
  key('KeyN');
  await frame();
  expect(s.duel.player.selected).toBe('flare');
  key('Digit5');
  await frame();
  expect(s.duel.player.selected).toBe('nova');
  click('.rv-kit-toggle');
  click('.rv-original-actions [aria-keyshortcuts="Shift+5"]');
  await frame();
  expect(s.duel.player.selected).toBeNull();
  expect(s.art?.kind).toBe('fireworks');
});

test('Free Protest keeps the foot HUD, police pair and pause after a legacy M key press', async()=>{
  const s = await launchFree();
  showFullDeck();
  const pair = s.session.field.supportKarts;
  expect(pair).toHaveLength(2);
  expect(host.querySelector('.rv-board, .rv-drive, [data-pedal]')).toBeNull();
  key('KeyM');
  key('KeyM','keyup');
  await frame(2);
  await frame();
  key('KeyM','keydown',{repeat:true});
  await frame();
  expect(s.tour.ride.active).toBe(-1);
  expect(host.querySelector('.rv-quick')).toBeTruthy();
  click('[aria-label="Pause"]');
  const before=structuredClone(pair);
  await frame(5000);
  expect(structuredClone(pair)).toEqual(before);
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(s.session.field.supportKarts).toBe(pair);
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('Free Protest collects a moving star with a kit selected and returns it once after pause', async () => {
  const s = await launchFree();
  key('KeyX');
  await frame();
  expect(s.duel.player.selected).toBe('chalk');
  const before = {...s.duel.player.ammo};
  s.starMist.glove.taken = true;
  const l = s.duel.light;
  Object.assign(l,{phase:'arrive', age:1.29, fromX:0, fromY:4, fromZ:-3, toX:0, toZ:-1});
  await frame();
  expect(host.querySelector('.rv-mist-guide').textContent).toContain('Dron');
  expect(host.querySelector('.rv-live-items button').textContent).toContain('Kap kapsulën');
  click('.rv-live-items button');
  await frame();
  expect(s.duel.player.selected).toBeNull();
  expect(l.phase).toBe('held');
  expect(host.querySelector('.rv-live-items button').textContent).toContain('Lësho kapsulën');
  click('[aria-label="Pause"]');
  const frozen = {...l};
  await frame(500);
  expect({...l}).toEqual(frozen);
  click('.rv-live-pause .rv-primary');
  await frame();
  key('KeyF');
  await frame();
  expect(l.phase).toBe('return');
  expect(s.boost).toBeGreaterThan(1.8);
  expect(s.duel.player.ammo).toEqual(before);
  expect(s.session.item.phase).toBe('loose');
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test.each(['marchers','police'])('a fourth district ends the contest for %s, then allows a continuing tour',async winner=>{
  const s=await launchFree();
  const board=s.tour.contest;
  if (winner==='marchers') {
    s.tour.completed.push(0,2,3);
    s.session.rounds=2;
  } else {
    board.police.push(0,2,3);
    s.duel.player.health=0;
    s.duel.player.fall=.6;
  }
  await frame();
  expect(board.winner).toBe(winner);
  expect(host.querySelector('.rv-live-pause h2').textContent).toMatch(winner==='marchers'?/Protestuesit fituan/:/Policia fitoi/);
  expect(host.querySelector('.rv-live-pause .rv-primary').textContent).toContain('Vazhdo');
  await frame();
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(last()).toBe(s);
  expect(s.outcome).toBe('');
  expect(s.tour.contest.winner).toBe(winner);
  expect(host.querySelector('.rv-contest')).toBeTruthy();
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('walking exposes the live street bag, single-use taps, and cancels queued marks on pause', async()=>{
  const s=await launchFree();
  click('.rv-city-toggle');
  click('.rv-city-leave');
  click('.rv-street-bag > button');
  expect(host.querySelectorAll('.rv-street-bag [aria-pressed]').length).toBeGreaterThanOrEqual(7);
  click('.rv-street-bag [aria-pressed]:nth-child(3)');
  await frame();
  expect(s.tour.streetKit.current).toBe('ink');
  click('.rv-street-bag > button:last-child');
  await frame();
  expect(s.tour.streetKit.marks).toHaveLength(1);
  expect(host.querySelector('.rv-street-bag > button:last-child').disabled).toBe(true);
  s.elapsed+=2;
  s.player.z-=7;
  key('KeyB');
  click('[aria-label="Pause"]');
  await frame(1000);
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(s.tour.streetKit.marks).toHaveLength(1);
  key('KeyG');
  key('KeyB');
  await frame();
  expect(s.tour.streetKit.marks).toHaveLength(2);
  expect(s.tour.streetKit.marks.at(-1).kind).toBe('bloom');
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('the district map suspends the simulation, discards motion and resumes without catching up',async()=>{
  const s=await launchFree();
  const elapsed=s.elapsed;
  const point=[s.player.x,s.player.z];
  key('KeyW');
  click('.rv-city-toggle');
  click('[data-site="6"]');
  await frame(5000);
  expect(s.elapsed).toBe(elapsed);
  expect(s.tour.walking).toBe(false);
  act(()=>host.querySelector('dialog').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
  expect(host.querySelector('dialog')).toBeNull();
  await frame();
  expect(s.elapsed).toBeCloseTo(elapsed+.1);
  expect(s.tour.walking).toBe(false);
  click('.rv-city-toggle');
  click('[data-site="6"]');
  click('.rv-map-start');
  expect(s.tour.destination).toBe(6);
  await frame();
  expect(s.elapsed).toBeCloseTo(elapsed+.2);
  expect(Math.hypot(s.player.x-point[0],s.player.z-point[1])).toBe(0);
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('first person keeps the scoreboard compact until details are requested',async()=>{
  const s=await launchFree();
  s.session.camera.kind='first';
  await frame();
  const toggle=host.querySelector('.rv-stats-toggle');
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(host.querySelector('.rv-live-score [aria-label="Tension"]')).toBeNull();
  expect(host.querySelector('.rv-contest [aria-label="Shëndeti i Turit"]')).toBeTruthy();
  click('.rv-stats-toggle');
  expect(host.querySelector('.rv-live-score [aria-label="Tension"]')).toBeTruthy();
  click('.rv-stats-toggle');
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
});

test.each([true,false])('pause puts Resume first and resets framing without moving the player, reduced motion %s',async reduce=>{
  vi.stubGlobal('matchMedia',vi.fn(()=>({matches:reduce})));
  const s=await launchFree();
  key('KeyV');
  await frame();
  const camera=s.session.camera;
  const startPitch=camera.pitch;
  const surface=host.querySelector('.rv-view-drag');
  surface.setPointerCapture=vi.fn();
  surface.getBoundingClientRect=()=>({width:390,height:844});
  for (const [type,x,y] of [['pointerdown',80,330],['pointerup',158,290]]) {
    const event=new MouseEvent(type,{bubbles:true,clientX:x,clientY:y});
    Object.defineProperty(event,'pointerId',{value:7});
    surface.dispatchEvent(event);
  }
  surface.dispatchEvent(new WheelEvent('wheel',{deltaY:-100}));
  expect(camera.zoom).toBeGreaterThan(1);
  expect(camera.pitch).toBeGreaterThan(startPitch);
  const yaw=camera.yaw;
  expect(yaw).toBeCloseTo(reduce ? .5 : .75);
  const elapsed=s.elapsed;
  click('[aria-label="Pause"]');
  await frame();
  const panel=host.querySelector('.rv-live-pause');
  expect(panel.querySelector('input,button,summary').textContent).toContain('Vazhdo');
  expect(panel.querySelector('details')?.open).toBe(false);
  const draws=street.draw.mock.calls.length;
  const player={...s.player};
  click('.rv-reset-view');
  await frame();
  expect(camera).toMatchObject({kind:'first',yaw,pitch:startPitch,zoom:1});
  expect(street.draw.mock.calls.length).toBe(draws+1);
  expect(frames.size).toBe(0);
  expect(s.elapsed).toBe(elapsed);
  expect(s.player).toEqual(player);
  expect(panel.querySelector('.rv-reset-view').disabled).toBe(true);
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(last()).toBe(s);
  expect(camera.zoom).toBe(1);
});

test('Reportazh follows the actual travel controls, suspends with the map, publishes and survives a restart', async () => {
  const {framing} = await import('./reportage.mjs');
  const {albumKey} = await import('./reportAlbum.mjs');
  const s=await launchFree();
  click('.rv-report-link');
  expect(host.querySelector('.rv-journal').open).toBe(true);
  expect(host.querySelector('.rv-journal-strip [aria-pressed=true]').title).toBe('Piramida');
  click('.rv-start-story');
  expect(s.tour.walking).toBe(true);
  expect(s.tour.destination).toBe(1);
  click('.rv-report-toggle');
  expect(s.session.camera.kind).toBe('first');
  expect(host.querySelector('.rv-report-lens')).toBeTruthy();
  const aim=()=>{
    const f=framing(s);
    s.session.camera.yaw+=f.heading;
    s.session.camera.pitch+=f.tilt;
  };
  aim();
  await frame();
  const progress=s.tour.report.progress;
  expect(progress).toBeGreaterThan(0);
  click('.rv-city-toggle');
  await frame();
  expect(s.tour.report.progress).toBe(progress);
  click('[aria-label="Close districts"]');
  for(let i=0;i<50 && !s.tour.report.published;i++) {
    aim();
    await frame();
  }
  expect(s.tour.report.published).toBe(true);
  expect(host.querySelector('.rv-report-result').textContent).toContain('200/200');
  expect(JSON.parse(localStorage.getItem(albumKey))[1].score).toBe(200);
  click('[aria-label="Pause"]');
  click('.rv-live-pause .rv-back');
  await frame();
  expect(last().tour.report.album[1].score).toBe(200);
  expect(last().tour.report.lens).toBe(false);
  expect(last().tour.report.district).toBe(-1);
  expect(localStorage.getItem(saveKey)).toEqual(save);
});

test('a photo itinerary pauses on the map, then changes the on-foot compass after two exposures', async()=>{
  const {framing}=await import('./reportage.mjs');
  const s=await launchFree(),r=s.tour.report;
  click('.rv-report-link');
  click('.rv-walk-tabs button:nth-child(2)');
  const menu=host.querySelector('.rv-photo-walk select');
  expect(menu.options).toHaveLength(4);
  change(menu,'3');
  expect(host.querySelectorAll('.rv-walk-stops span')).toHaveLength(7);
  change(menu,'0');
  expect([...host.querySelectorAll('.rv-walk-stops span')].map(node=>node.textContent))
    .toEqual(['2 Piramida','3 Dajti','6 Bashkia']);
  click('.rv-start-walk');
  expect(r.walk.stops).toEqual([1,2,5]);
  expect(host.querySelector('.rv-report-toggle').textContent).toContain('1/3');
  click('.rv-report-toggle');
  for(let i=0;i<64 && !r.published;i++){
    const f=framing(s);
    s.session.camera.yaw+=f.heading;
    s.session.camera.pitch+=f.tilt;
    await frame();
  }
  expect(r.walk.pages).toHaveLength(1);
  expect(host.querySelector('.rv-report-result').textContent).toContain('Më pas · Dajti');
  click('.rv-report-link');
  expect(host.querySelector('.rv-photo-walk [role=status]').textContent).toContain('1 / 3');
  const before=r.walk.wait;
  await frame(9000);
  expect(r.walk.wait).toBe(before);
  click('[aria-label="Close districts"]');
  for(let i=0;i<32&&r.published;i++)await frame();
  expect(r.district).toBe(2);
  expect(s.tour.destination).toBe(2);
  expect(s.session.camera.kind).toBe('follow');
  expect(host.querySelector('.rv-city-toggle').textContent).toContain('Dajti');
  expect(host.querySelector('.rv-report-away').textContent).toContain('2/3');
  click('.rv-city-toggle');
  click('.rv-stop-story');
  expect(r.walk).toBeNull();
  expect(r.album[1].score).toBe(200);
  expect(localStorage.getItem(saveKey)).toEqual(save);
});

test('the newspaper uses local game frames only and still renders a damaged pair',async()=>{
  const {edition}=await import('./PhotoEdition');
  const decoded=[];
  vi.stubGlobal('Image',class {async decode(){decoded.push(this.src);}});
  const pen={fillRect:vi.fn(),fillText:vi.fn(),drawImage:vi.fn()};
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(pen);
  const url='data:image/jpeg;base64,AAAA';
  vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue(url);
  const row={score:178,prints:[{score:82,image:'https://invalid.example/untrusted.jpg'},{score:96,image:url}]};
  expect(await edition('Reportazh',[1],[row])).toBe(url);
  expect(decoded).toEqual([url]);
  expect(pen.drawImage).toHaveBeenCalledOnce();
  expect(pen.fillText.mock.calls.flat()).toContain('Pa pamje');
  row.prints[1].image='';
  await expect(edition('Reportazh',[1],[row])).rejects.toThrow('Missing pictures');
  expect(decoded).toEqual([url]);
});

test('a held stick, drag and pinch survive automatic street entry and cancel on pause', async () => {
  change(host.querySelector('.rv-setup select'), '30');
  const s=await launchFree();
  const surface=host.querySelector('.rv-view-drag'), pad=host.querySelector('.rv-stick');
  surface.getBoundingClientRect=()=>({width:390,height:844});
  pad.getBoundingClientRect=()=>({left:15,top:640,width:100,height:100});
  for (const el of [surface,pad]) {
    el.setPointerCapture=vi.fn();
    el.releasePointerCapture=vi.fn();
    el.hasPointerCapture=()=>true;
  }
  let stamp=1;
  const send=(el,type,id,x,y)=>{
    const e=new MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y});
    Object.defineProperties(e,{pointerId:{value:id},timeStamp:{value:stamp++}});
    act(()=>{ el.dispatchEvent(e); });
  };
  Object.assign(s.player,{x:0,z:2.98,vz:4.2});
  send(pad,'pointerdown',10,65,730);
  send(surface,'pointerdown',20,200,340);
  await frame(24);
  expect(s.tour.walking).toBe(true);
  expect(host.querySelector('.rv-live').dataset.walking).toBe('true');
  send(surface,'pointermove',20,213,340);
  send(surface,'pointerdown',21,313,340);
  send(pad,'pointermove',10,65,650);
  const session=s.session;
  for(let n=0;n<18 && s.tour.walking;n++) await frame(32);
  expect(s.tour.walking).toBe(false);
  expect(s.tour.joinSerial).toBe(1);
  expect(s.session).not.toBe(session);
  expect(host.querySelector('.rv-live').dataset.walking).toBe('false');
  expect(s.player.vz).toBeLessThan(-2);
  expect(surface.releasePointerCapture).not.toHaveBeenCalled();
  send(surface,'pointermove',21,343,340);
  expect(s.session.camera.zoom).toBeCloseTo(1.3);
  send(surface,'pointerup',21,343,340);
  const yaw=s.session.camera.yaw;
  send(surface,'pointermove',20,243,340);
  expect(s.session.camera.yaw-yaw).toBeCloseTo(30*2.5/390/1.3);
  expect(pad.setPointerCapture).toHaveBeenCalledTimes(1);
  click('[aria-label="Pause"]');
  expect(surface.releasePointerCapture).toHaveBeenCalledWith(20);
  const stopped={...s.session.camera};
  send(surface,'pointermove',20,60,240);
  expect(s.session.camera).toEqual(stopped);
});

// Secondary touch contacts do not reliably get a compatibility click in a
// WebView. Dispatch the real edges independently, including out-of-order IDs.
function finger(selector) {
  const el = host.querySelector(selector);
  expect(el,selector).toBeTruthy();
  const captured = new Set();
  el.setPointerCapture = vi.fn(id => captured.add(id));
  el.hasPointerCapture = id => captured.has(id);
  el.releasePointerCapture = vi.fn(id => captured.delete(id));
  const send = (type, id, x=190, y=340, detail=0) => {
    const e = new MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,detail});
    Object.defineProperties(e, {
      pointerId:{value:id}, pointerType:{value:'touch'}, isPrimary:{value:id===1}
    });
    act(() => { el.dispatchEvent(e); });
    if (type==='pointerup' || type==='pointercancel' || type==='lostpointercapture') captured.delete(id);
  };
  return {el,send};
}

test('simultaneous stick, view, zoom and dodge work without a compatibility click',async()=>{
  const s = await launchFree(), camera = s.session.camera;
  showFullDeck();
  const stick = finger('.rv-stick'), view = finger('.rv-view-drag');
  const zoom = finger('.rv-focus'), dodge = finger('.rv-dodge');
  stick.el.getBoundingClientRect=()=>({left:15,top:640,width:100,height:100});
  view.el.getBoundingClientRect=()=>({width:390,height:844});
  stick.send('pointerdown',1,65,655);
  view.send('pointerdown',2);
  view.send('pointermove',2,208,340);
  expect(camera.yaw).toBeGreaterThan(0);
  zoom.send('pointerdown',3);
  zoom.send('pointerup',3);
  expect(camera.zoom).toBeCloseTo(1.6);
  zoom.send('click',3,190,340,1);
  expect(camera.zoom).toBeCloseTo(1.6);
  dodge.send('pointerdown',4);
  dodge.send('pointerup',4);
  await frame(24);
  expect(s.session.dash).toBeGreaterThan(0);
  expect(s.session.dashY).toBeGreaterThan(.8);
  const yaw = camera.yaw;
  view.send('pointermove',2,223,340);
  expect(camera.yaw).toBeGreaterThan(yaw);
  expect(view.el.releasePointerCapture).not.toHaveBeenCalled();
  expect(stick.el.setPointerCapture.mock.calls).toEqual([[1]]);
  expect(stick.el.querySelector('span').style.transform).not.toBe('translate(0px,0px)');
  view.send('pointercancel',2);
  stick.send('pointerup',1);
});

test('a cancelled Rally cannot replay at the next tick or cancel an independent keyboard tap', async()=>{
  const s = await launchFree();
  // The manual deck always offers Rally, even outside the circle.
  showFullDeck();
  const action = finger('.rv-action');
  action.send('pointerdown',2);
  action.send('pointercancel',2);
  await frame(17);
  expect(s.session.action).toBe(false);
  action.send('pointerdown',3);
  action.send('lostpointercapture',3);
  await frame(17);
  expect(s.session.action).toBe(false);
  key('KeyE');
  key('KeyE','keyup');
  action.send('pointerdown',4);
  action.send('pointercancel',4);
  await frame(17);
  expect(s.session.action).toBe(true);
  await frame(17);
  expect(s.session.action).toBe(false);
  action.send('pointerdown',5);
  action.send('pointercancel',6);
  action.send('pointerup',5);
  await frame(17);
  expect(s.session.action).toBe(true);
  await frame(17);
  expect(s.session.action).toBe(false);
});

test('opening Districts relinquishes active controls and old contacts cannot steer after close',async()=>{
  const s = await launchFree();
  const stick = finger('.rv-stick'), view = finger('.rv-view-drag'), guard = finger('.rv-guard');
  stick.el.getBoundingClientRect=()=>({left:15,top:640,width:100,height:100});
  stick.send('pointerdown',1,65,655);
  view.send('pointerdown',2);
  guard.send('pointerdown',3);
  await frame(17);
  expect(s.session.guard).toBe(true);
  click('.rv-city-toggle');
  expect(guard.el.releasePointerCapture).toHaveBeenCalledWith(3);
  expect(view.el.releasePointerCapture).toHaveBeenCalledWith(2);
  click('[aria-label="Close districts"]');
  const yaw = s.session.camera.yaw;
  view.send('pointermove',2,230,180);
  expect(s.session.camera.yaw).toBe(yaw);
  await frame(17);
  expect(s.session.guard).toBe(false);
  const next = finger('.rv-guard');
  next.send('pointerdown',4);
  await frame(17);
  expect(s.session.guard).toBe(true);
  next.send('pointercancel',4);
});

test('marking another battle retains the current kit, ammunition, camera and live opponents',async()=>{
  const s = await launchFree();
  key('Digit3');
  key('Digit3','keyup');
  await frame();
  const {selected,ammo}=s.duel.player;
  expect(selected).toBeTruthy();
  const actors=s.duel.actors, camera=s.session.camera;
  click('.rv-city-toggle');
  click('[data-district="4"]');
  await frame();
  expect(s.tour).toMatchObject({walking:false,guided:true,destination:4});
  expect(s.duel.actors).toBe(actors);
  expect(s.session.camera).toBe(camera);
  expect(s.duel.player.selected).toBe(selected);
  expect(s.duel.player.ammo).toBe(ammo);
  click('.rv-city-toggle');
  click('.rv-city-leave');
  expect(s.tour).toMatchObject({walking:false,guided:false,destination:-1});
});

test('kit opens under another finger and releases hidden controls, quick changes keep movement',async()=>{
  const s = await launchFree();
  showFullDeck();
  const stick = finger('.rv-stick'), guard = finger('.rv-guard');
  stick.el.getBoundingClientRect=()=>({left:15,top:640,width:100,height:100});
  stick.send('pointerdown',1,65,655);
  const item = finger('.rv-art [aria-keyshortcuts="3"]');
  item.send('pointerdown',2);
  item.send('pointerup',2);
  await frame();
  expect(s.duel.player.selected).toBe('chalk');
  expect(host.querySelector('.rv-stick')).toBe(stick.el);
  expect(s.player.vz).toBeLessThan(0);
  guard.send('pointerdown',3);
  const kit = finger('.rv-kit-toggle');
  kit.send('pointerdown',4);
  kit.send('pointerup',4);
  expect(guard.el.releasePointerCapture).toHaveBeenCalledWith(3);
  expect(host.querySelector('.rv-kit-sheet')).toBeTruthy();
  click('[aria-label="Close kit"]');
  await frame();
  expect(s.session.guard).toBe(false);
  expect(host.querySelector('.rv-stick')).toBe(stick.el);
  expect(s.player.vz).toBeLessThan(0);
  stick.send('pointerup',1);
});

test('launches a timed relay through Revolucion, holds a signal, and does not alter Free Protest', async () => {
  const entry = Array.from(host.querySelectorAll('.rv-brief button')).find(b=>b.textContent.includes('Stafetë sinjali'));
  expect(entry).toBeTruthy();
  act(() => entry.click());
  await frame();
  const march = last();
  expect(march.tour.walking).toBe(true);
  expect(host.querySelector('.rv-relay-card')).not.toBeNull();
  expect(host.querySelector('.rv-relay-card').textContent).toContain('Sinjali 1/3');
  const {x,z} = toLocal(march.tour.district,relayStops[0].world);
  Object.assign(march.player,{x,z,vx:0,vz:0});
  await frame();
  expect(host.querySelector('button.rv-relay-hold').disabled).toBe(false);
  const sync = finger('button.rv-relay-hold');
  sync.send('pointerdown',77);
  for (let i=0;i<9;i++) await frame();
  sync.send('pointercancel',77);
  await frame();
  expect(host.querySelector('.rv-relay-card').textContent).toContain('Sinjali 1/3');
  key('KeyU');
  for (let i=0;i<15;i++) await frame();
  key('KeyU','keyup');
  expect(host.querySelector('.rv-relay-card').textContent).toContain('Sinjali 2/3');
  const clock = host.querySelector('.rv-relay-card time').textContent;
  key('Escape');
  await frame(5000);
  const resume=Array.from(host.querySelectorAll('button')).find(b=>b.textContent.trim()==='Vazhdo');
  expect(resume).toBeTruthy();
  act(() => resume.click());
  await frame();
  expect(host.querySelector('.rv-relay-card time').textContent).toBe(clock);
  key('Escape');
  const back=Array.from(host.querySelectorAll('button')).find(b=>b.textContent.trim()==='Tubim i lirë');
  expect(back).toBeTruthy();
  act(() => back.click());
  const free = await launchFree();
  expect(free.tour.walking).toBe(false);
  expect(host.querySelector('.rv-relay-card')).toBeNull();
  expect(localStorage.getItem(saveKey)).toBe(save);
});

test('simple controls default to one call per tap, cancel on pause and keep full controls optional', async () => {
  const s = await launchFree(), u = s.session;
  expect(host.querySelector('.rv').dataset.simple).toBe('true');
  expect(host.querySelector('.rv-quick, .rv-swap, .rv-focus, .rv-sprint')).toBeNull();
  Object.assign(s.player,{...u.target,vx:0,vz:0});
  await frame();
  const call = finger('.rv-action');
  call.send('pointerdown', 3);
  call.send('pointerup', 3);
  await frame();
  expect(u.calling).toBe(true);
  expect(host.querySelector('.rv-call-progress')).toBeTruthy();
  await frame();
  const partial = u.progress;
  click('[aria-label="Pause"]');
  expect(u.calling).toBe(false);
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(u.progress).toBe(partial);
  click('.rv-action');
  for (let i=0;i<35;i++) await frame();
  expect(u.rounds).toBe(1);
  expect(u.progress).toBe(0);
  expect(u.calling).toBe(false);
  showFullDeck();
  checkTuriActions();
  expect(host.querySelector('.rv-focus')).toBeTruthy();
});

test('equipment stays live with keyboard movement, live pickups and one selection per shortcut',async()=>{
  const s = await launchFree();
  key('KeyW');
  await frame();
  const elapsed = s.elapsed, z=s.player.z;
  click('.rv-kit-toggle');
  await frame();
  expect(s.elapsed).toBeCloseTo(elapsed + .1);
  expect(frames.size).toBe(1);
  expect(s.player.z).toBeLessThan(z);
  key('KeyC');
  key('KeyC','keydown',{repeat:true});
  expect(s.duel.commands).toEqual([{type:'select',kind:'ink'}]);
  expect(host.querySelector('.rv-kit-sheet')).toBeNull();
  await frame();
  expect(s.duel.player.selected).toBe('ink');
  expect(s.elapsed).toBeCloseTo(elapsed + .2);
  expect(s.player.vz).toBeLessThan(-1.6);
  expect(host.querySelector('.rv-focus')).toBeTruthy();
  key('KeyW','keyup');
  click('.rv-kit-toggle');
  key('Escape');
  await frame();
  expect(host.querySelector('.rv-kit-sheet,.rv-live-pause')).toBeNull();
  expect(s.elapsed).toBeCloseTo(elapsed + .3);
});

test('a captured slide over live kit slots preserves stick and camera, releasing one selection',async()=>{
  const s=await launchFree(), camera=s.session.camera;
  const stick=finger('.rv-stick'), look=finger('.rv-view-drag'), kit=finger('.rv-kit-toggle');
  stick.el.getBoundingClientRect=()=>({left:15,top:640,width:100,height:100});
  look.el.getBoundingClientRect=()=>({width:390,height:844});
  stick.send('pointerdown',1,65,655);
  look.send('pointerdown',2);
  kit.send('pointerdown',3,348,760);
  const pick=host.querySelector('button[data-kit=chalk]');
  const at=document.elementFromPoint;
  try {
    document.elementFromPoint=()=>pick.querySelector('svg');
    kit.send('pointermove',3,259,565);
    expect(pick.dataset.highlight).toBe('true');
    kit.send('pointerup',4,259,565);
    expect(s.duel.commands).toHaveLength(0);
    expect(host.querySelector('.rv-stick')).toBe(stick.el);
    expect(host.querySelector('.rv-view-drag')).toBe(look.el);
    look.send('pointermove',2,230,340);
    const before=s.player.z;
    await frame();
    expect(s.player.z).toBeLessThan(before);
    expect(camera.yaw).toBeGreaterThan(0);
    kit.send('pointerup',3,259,565);
    kit.send('lostpointercapture',3);
    kit.send('click',3,259,565,1);
    expect(s.duel.commands).toEqual([{type:'select',kind:'chalk'}]);
    await frame();
    expect(s.duel.player.selected).toBe('chalk');
    expect(host.querySelector('.rv-kit-sheet')).toBeNull();
  } finally {
    if (at) document.elementFromPoint=at;
    else delete document.elementFromPoint;
  }
});

test('lost capture, cancellation, outside release and pause never commit a quick selection',async()=>{
  const s=await launchFree();
  const kit=finger('.rv-kit-toggle');
  for(const event of ['pointercancel','lostpointercapture','pointerup']){
    kit.send('pointerdown',3);
    kit.send(event,3,-1,-1);
    expect(host.querySelector('.rv-kit-sheet')).toBeNull();
    expect(s.duel.commands).toHaveLength(0);
  }
  kit.send('pointerdown',3);
  const elapsed=s.elapsed;
  key('KeyP');
  expect(kit.el.releasePointerCapture).toHaveBeenCalledWith(3);
  kit.send('pointerup',3);
  await frame(5000);
  expect(s.elapsed).toBe(elapsed);
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(host.querySelector('.rv-kit-sheet')).toBeNull();
  expect(s.duel.player.selected).toBeNull();
});

test('rescue interrupts a live picker, releases movement and preserves the camera and pause',async()=>{
  const s=await launchFree(), field=s.session.field;
  key('KeyC');
  await frame();
  const stick=finger('.rv-stick'), kit=finger('.rv-kit-toggle');
  stick.el.getBoundingClientRect=()=>({left:15,top:640,width:100,height:100});
  stick.send('pointerdown',1,65,655);
  key('KeyW');
  kit.send('pointerdown',2);
  expect(requestRescue(s,-1,'rubber')).toBe(true);
  await frame();
  expect(host.querySelector('.rv-stick,.rv-kit-sheet,.rv-kit-toggle,.rv-tag-ring,.rv-tag')).toBeNull();
  expect(host.querySelector('.rv-view-drag')).toBeTruthy();
  expect(kit.el.releasePointerCapture).toHaveBeenCalledWith(2);
  kit.send('pointerup',2);
  key('KeyX');
  key('Enter');
  expect(s.duel.commands).toHaveLength(0);
  key('KeyP');
  const elapsed=s.elapsed;
  await frame(2000);
  expect(s.elapsed).toBe(elapsed);
  click('.rv-live-pause .rv-primary');
  await frame();
  expect(host.querySelector('.rv-kit-toggle')).toBeNull();
  for (let i=0; i<850 && field.player.rescue; i++)
    step(s,{x:0,y:0,sprint:false,action:false},1/60);
  expect(field.player.rescue).toBe('');
  await frame();
  expect(host.querySelector('.rv-stick')).toBeTruthy();
  expect(host.querySelector('.rv-kit-toggle')).toBeTruthy();
  expect(s.duel.player.selected).toBe('ink');
  expect(s.duel.held).toBe(false);
  expect(s.player.vz).toBeCloseTo(0);
  key('KeyW');
  await frame();
  expect(s.player.vz).toBeLessThan(0);
  key('KeyW','keyup');
});

test('non-primary thumb can tap a kit slot without a browser click',async()=>{
  const s=await launchFree();
  const kit=finger('.rv-kit-toggle');
  kit.send('pointerdown',2);
  kit.send('pointerup',2);
  const ink=finger('button[data-kit=ink]');
  ink.send('pointerdown',2);
  expect(s.duel.commands).toHaveLength(0);
  ink.send('pointerup',2);
  expect(s.duel.commands).toEqual([{type:'select',kind:'ink'}]);
  await frame(20);
  expect(s.duel.player.selected).toBe('ink');
  // A successful pick should display the action on the first simulation frame.
  expect(host.querySelector('.rv-arcade').dataset.kit).toBe('ink');
});

test('Afrohu commits on release, stops at the circle and leaves Bashko to the player',async()=>{
  const s = await launchFree(), u = s.session;
  expect(host.querySelector('.rv-live').dataset.compact).toBe('true');
  const approach = finger('.rv-step-in');
  approach.send('pointerdown', 2);
  approach.send('pointercancel', 2);
  await frame();
  expect(u.guide).toBeNull();
  approach.send('pointerdown', 3);
  approach.send('pointerup', 3);
  expect(u.guide).toBeTruthy();
  expect(host.querySelector('.rv-action').textContent).toContain('Ndalo');
  for(let i=0; i<65 && u.guide; ++i) await frame();
  await frame();
  expect(u.near).toBe(true);
  expect(u.calling).toBe(false);
  expect(u.progress).toBe(0);
  expect(host.querySelector('.rv-action').textContent).toContain('Bashko');
  click('.rv-action');
  await frame();
  expect(u.calling).toBe(true);
  expect(u.progress).toBeGreaterThan(0);
});

test('guide yields to movement, a second tap, menus and pause without a delayed restart',async()=>{
  const s = await launchFree(), u=s.session;
  click('.rv-more');
  expect(host.querySelector('.rv-live').dataset.compact).toBe('false');
  click('.rv-stats-toggle');
  click('.rv-step-in');
  click('.rv-step-in');
  expect(u.guide).toBeNull();
  click('.rv-step-in');
  key('KeyD');
  await frame();
  key('KeyD','keyup');
  expect(u.guide).toBeNull();
  for (const [open,close] of [['.rv-kit-toggle','[aria-label="Close kit"]'],
      ['.rv-city-toggle','[aria-label="Close districts"]'],['[aria-label="Pause"]','.rv-live-pause .rv-primary']]) {
    click('.rv-step-in');
    expect(u.guide).toBeTruthy();
    click(open);
    expect(u.guide).toBeNull();
    click(close);
    await frame();
    expect(u.guide).toBeNull();
  }
});

test('a completed district offers a walk to a remaining gathering without teleporting or changing the save',async()=>{
  const s=await launchFree(), t=s.tour;
  t.completed.push(t.district);
  t.contest.zones[t.district].owner='marchers';
  await frame();
  expect(host.querySelector('.rv-step-in')).toBeNull();
  expect(host.querySelector('.rv-next-area')?.textContent).toContain('Nisu');
  expect(host.querySelector('.rv-city-next')).toBeNull();
  const {x,z}=s.player;
  click('.rv-next-area');
  expect(t.walking).toBe(false);
  expect(t.guided).toBe(true);
  expect(t.destination).toBeGreaterThanOrEqual(0);
  expect(t.completed).not.toContain(t.destination);
  expect(Math.hypot(x-s.player.x,z-s.player.z)).toBeLessThan(.01);
  expect(localStorage.getItem(saveKey)).toBe(save);
});
