import {afterEach, expect, test, vi} from 'vitest';
import * as T from 'three';
import {floorMap, releaseArenaTexture, ribbonMap, TPG_ICON} from './arenaGraphics.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('one shared TPG decode paints the mounted ribbons and floor, ignoring a retired scene', () => {
  const images = [];
  vi.stubGlobal('Image', class extends EventTarget {
    constructor() { super(); images.push(this); }
  });
  const gradient = () => ({ addColorStop() {} });
  const contexts = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    const ctx = {
      createRadialGradient: gradient, createLinearGradient: gradient, createPattern() {},
      getTransform: () => ({}), setTransform() {}, save() {}, restore() {}, scale: vi.fn(), translate() {},
      rotate() {}, arc() {}, beginPath() {}, fill() {}, stroke() {}, fillText() {}, fillRect() {},
      drawImage: vi.fn()
    };
    contexts.push(ctx);
    return ctx;
  });
  const retired = ribbonMap(T, 'Pool');
  const banner = ribbonMap(T, 'Snooker');
  const floor = floorMap(T, 'Snooker', [1.78, 3.57]);
  // The baked pool is wider than the feet, longer along Z and scaled
  // in the same 11.2 m canvas space as the printed court markings.
  const pool = contexts[2].scale.mock.calls.filter(([x, y]) => x > 10 && y > 10);
  expect(pool).toHaveLength(1);
  expect(pool[0][0] * 11.2 / 1024).toBeGreaterThan(1.78 / 2);
  expect(pool[0][1] * 11.2 / 1024).toBeGreaterThan(3.57 / 2);
  expect(pool[0][1] / pool[0][0]).toBeCloseTo(1.9, 1);
  // Context loss releases the banner's GPU data before its logo finishes.
  releaseArenaTexture(banner);
  retired.dispose();
  expect(images).toHaveLength(1);
  expect(images[0].src).toBe(TPG_ICON);
  expect(TPG_ICON).toBe('/assets/icons/file_00000000362481f7978631c42572193f.png');
  const version = banner.version;
  images[0].dispatchEvent(new Event('load'));
  expect(banner.version).toBe(version + 1);
  expect(retired.version).toBe(version);
  expect(contexts[0].drawImage).not.toHaveBeenCalled();
  expect(contexts[1].drawImage).toHaveBeenCalledTimes(4);
  expect(contexts[2].drawImage).toHaveBeenCalledTimes(2);
  banner.dispose();
  floor.dispose();
  images[0].onload();
});
