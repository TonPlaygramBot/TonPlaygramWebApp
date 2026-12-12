import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, test, expect, vi } from 'vitest';
import { saveKey, step } from './campaign.mjs';
import Revolucion from './Revolucion';

const street = vi.hoisted(() => ({ draw: vi.fn(), dispose: vi.fn() }));
vi.mock('./scene', () => ({ createStreet: async () => street }));
vi.mock('./sound', () => ({
  MarchAudio: class { enable() {} dispose() {} tick() {} cue() {} }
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
