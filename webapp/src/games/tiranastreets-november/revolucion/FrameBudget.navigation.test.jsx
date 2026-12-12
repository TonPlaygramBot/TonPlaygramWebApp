import { expect, test, vi } from 'vitest';
import { streetResolution, readStreetQuality, saveStreetQuality } from './frameBudget';

test('scenery-only rendering reduces resolution under sustained load and restores it on exit', () => {
  let width = 360, height = 800, ratio = .9;
  const sizes = [];
  const sample = streetResolution({
    getSize: out => out.set(width, height),
    getPixelRatio: () => ratio,
    setDrawingBufferSize: (w, h, dpr) => { sizes.push([w,h,dpr]); ratio = dpr; }
  });
  for (let i = 0; i < 120; i++) sample(1 / 60, true, 3);
  expect(sizes).toEqual([]);
  for (let i = 0; i < 120; i++) sample(1 / 20, true, 3);
  expect(ratio).toBeCloseTo(.81);
  const count = sizes.length;
  sample(0, true, 3);
  expect(sizes).toHaveLength(count);
  width = 430;
  height = 932;
  ratio = .9;
  sample(.03, true, 3);
  expect(sizes.at(-1)).toEqual([430,932,.81]);
  sample(.03, false, 3);
  expect(ratio).toBe(.9);
});

function street(device, width = 390, height = 844) {
  const state = { width, height, ratio: .9, allocations: 0 };
  const sample = streetResolution({
    getSize: out => out.set(state.width, state.height),
    getPixelRatio: () => state.ratio,
    setDrawingBufferSize: (w, h, ratio) => {
      expect([w,h]).toEqual([state.width,state.height]);
      state.ratio = ratio;
      state.allocations++;
    }
  }, device);
  const run = (fps, seconds, mode = 'sharp') => {
    for (let frame = 0; frame < fps * seconds; ++frame) sample(1 / fps, true, 3, mode);
  };
  return { state, sample, run };
}

test.each([['battery',1],['balanced',1.5],['high',1.8]])('Free Protest auto selects a native device ceiling for %s', (device, ratio) => {
  const { state, sample, run } = street(device);
  run(60, 10, 'auto');
  expect(state.ratio).toBe(ratio);
  expect(state.allocations).toBe(1);
  sample(0, true, 1, 'auto');
  expect(state.ratio).toBe(1);
  sample(0, false, 3);
  expect(state.ratio).toBe(.9);
  sample(1/60, true, 3);
  expect(state.ratio).toBe(.9);
});

test.each([[360,800],[390,844],[430,932],[2560,1440]])('Sharp stays within the native and pixel budgets at %i×%i', (width, height) => {
  const { state, sample } = street('high', width, height);
  sample(0, true, 3, 'sharp');
  expect(state.ratio).toBeCloseTo(Math.min(2.5, Math.sqrt(2_000_000/(width*height))));
  expect(Math.floor(width*state.ratio)*Math.floor(height*state.ratio)).toBeLessThanOrEqual(2_000_000);
  sample(0, true, 1, 'sharp');
  expect(state.ratio).toBeLessThanOrEqual(1);
});

test('a long gathering can lower Sharp all the way to a mobile buffer and recover without allocations per frame', () => {
  const { state, sample, run } = street('balanced');
  run(15, 1);
  expect(state.allocations).toBe(1);
  run(15, 12);
  expect(state.allocations).toBe(4);
  expect(state.ratio).toBeCloseTo(.72);
  run(60, 3);
  expect(state.allocations).toBe(4);
  run(60, 55);
  expect(state.allocations).toBe(7);
  expect(state.ratio).toBeCloseTo(Math.sqrt(2_000_000/(390*844)));
  sample(.01, false, 3);
  expect(state.ratio).toBe(.9);
});

test('paused choices and resizes apply immediately, without carry-over between modes', () => {
  const { state, sample, run } = street('balanced');
  run(15, 8);
  expect(state.ratio).toBeLessThan(1.5);
  sample(0, true, 3, 'auto');
  expect(state.ratio).toBe(1.5);
  sample(0, true, 3, 'sharp');
  const initial = state.ratio;
  for (let i = 0; i < 500; i++) sample(0, true, 3, 'sharp');
  expect(state.ratio).toBe(initial);
  state.width = 360;
  state.height = 800;
  state.ratio = .9;
  sample(0, true, 3, 'sharp');
  expect(state.ratio).toBe(2.5);
  state.ratio = .9;
  sample(0, true, 3, 'sharp');
  expect(state.ratio).toBe(2.5);
  sample(0, true, 3);
  expect(state.ratio).toBe(.9);
});

test('quality preferences survive reload and remain separate from the game save', () => {
  const untouched = localStorage.getItem('tirana27.revolucion.v1');
  saveStreetQuality('sharp');
  expect(readStreetQuality()).toBe('sharp');
  saveStreetQuality('auto');
  expect(readStreetQuality()).toBe('auto');
  expect(localStorage.getItem('tirana27.revolucion.v1')).toBe(untouched);
  localStorage.removeItem('tirana27.revolucion.quality.v1');
});

test('private web views can choose Sharp during the current run', () => {
  const deny = () => { throw new Error('storage denied'); };
  vi.stubGlobal('localStorage', { getItem: deny, setItem: deny });
  try {
    expect(readStreetQuality()).toBe('auto');
    expect(saveStreetQuality('sharp')).toBe('sharp');
  } finally {
    vi.unstubAllGlobals();
  }
});
