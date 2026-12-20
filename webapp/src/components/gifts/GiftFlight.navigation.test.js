import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flyGift, giftAnchor, sampleGiftArc } from './giftFlight.js';
import { GIFT_BY_ID } from '../../utils/nftGifts.js';

let frame, tick, reduced, stop;
const gift = GIFT_BY_ID.lucky_dice;
const deliver = () => {
  stop = flyGift({ gift, from: 0, to: 1, name: 'Ava' });
};
const layer = () => document.querySelector('.tpg-flight');
const icon = () => layer().querySelector('img');
function seat(index, x, y, attr = 'data-player-index') {
  const anchor = document.createElement('div');
  anchor.setAttribute(attr, String(index));
  anchor.getBoundingClientRect = () => ({ left: x - 20, top: y - 20, width: 40, height: 40 });
  document.body.appendChild(anchor);
  return anchor;
}
beforeEach(() => {
  reduced = false;
  vi.useFakeTimers();
  const start = performance.now();
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  vi.stubGlobal('requestAnimationFrame', (fn) => {
    frame = fn;
    return 42;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    frame = undefined;
  });
  tick = (ms) => frame(start + ms);
});
afterEach(() => {
  stop?.();
  frame = undefined;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([
  [360, 800],
  [390, 844],
  [430, 932],
  [844, 390]
])('keeps the full token on the display at %sx%s', (w, h) => {
  const a = { x: 18, y: h - 22 },
    b = { x: w - 18, y: 22 };
  for (let i = 0; i <= 100; i++) {
    const { x, y, scale } = sampleGiftArc(a, b, i / 100, w, h);
    expect(Math.min(x, y, w - x, h - y)).toBeGreaterThanOrEqual(24 * scale - 1e-5);
  }
  const midway = sampleGiftArc(a, b, 0.5, w, h);
  expect(Math.hypot(midway.x - w / 2, midway.y - h / 2)).toBeGreaterThan(55);
  expect(sampleGiftArc(a, b, 1, w, h)).toMatchObject(b);
});
it('lands on the moving avatar, keeping the initial takeoff point', () => {
  const origin = seat(0, 320, 680);
  const end = seat(1, 360, 40, 'data-snooker-player');
  const image = document.createElement('img');
  image.getBoundingClientRect = () => ({ left: 190, top: 80, width: 40, height: 40 });
  end.appendChild(image);
  expect(giftAnchor(1)).toBe(image);
  deliver();
  origin.remove();
  tick(400);
  expect(icon().style.transform).not.toContain('210px,100px');
  image.getBoundingClientRect = () => ({ left: 266, top: 120, width: 40, height: 40 });
  tick(948);
  expect(icon().style.transform).toContain('286px,140px');
  expect(layer().textContent).toContain('Ava');
  tick(1500);
  expect(layer()).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});
it('replaces an orphaned seat with a short receipt and clears everything on pagehide', () => {
  seat(0, 90, 460, 'data-gift-seat');
  const end = seat(1, 90, 64, 'data-gift-seat');
  deliver();
  expect(frame).toBeTypeOf('function');
  end.remove();
  tick(286);
  expect(layer().className).toContain('receipt');
  expect(icon().style.opacity).toBe('');
  window.dispatchEvent(new Event('pagehide'));
  expect(layer()).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});
it('respects reduced motion, avoids overlapping flights and expires a receipt without frames', () => {
  seat(0, 170, 460);
  seat(1, 150, 60);
  deliver();
  reduced = true;
  deliver();
  expect(document.querySelectorAll('.tpg-flight')).toHaveLength(1);
  expect(frame).toBeUndefined();
  expect(layer().className).toContain('receipt');
  vi.advanceTimersByTime(1200);
  expect(layer()).toBeNull();
});

it('keeps the arc continuous when a moving seat crosses the center', () => {
  const mid = window.innerWidth / 2;
  seat(0, mid, 680);
  const end = seat(1, mid - 1, 85);
  deliver();
  const x = () => parseFloat(icon().style.transform.split('translate3d(')[1]);
  tick(450);
  const before = x();
  end.getBoundingClientRect = () => ({ left: mid - 19, top: 65, width: 40, height: 40 });
  tick(466);
  expect(Math.abs(x() - before)).toBeLessThan(3);
});
