import { describe, expect, it } from 'vitest';
import { createSnakeFrameClock } from './snakeRenderTiming';

describe('Snake render timing', () => {
  it.each([[60, 90], [120, 50], [90, 60], [60, 30]])('keeps animation time at real speed on a %i Hz display with a %i FPS limit', (displayHz, limit) => {
    const clock = createSnakeFrameClock();
    let elapsed = 0;
    let rendered = 0;
    for (let frame = 0; frame <= displayHz * 10; frame += 1) {
      const delta = clock.next(frame * 1000 / displayHz, limit);
      if (delta !== null) { elapsed += delta; rendered += 1; }
    }
    expect(elapsed).toBeCloseTo(10, 1);
    expect(rendered).toBeLessThanOrEqual(Math.min(displayHz, limit) * 10 + 2);
  });

  it('caps background gaps and restarts without carrying stale time', () => {
    const clock = createSnakeFrameClock();
    expect(clock.next(0, 60)).toBe(0);
    expect(clock.next(60_000, 60)).toBe(0.2);
    clock.reset();
    expect(clock.next(120_000, 60)).toBe(0);
    expect(clock.next(NaN, 60)).toBeNull();
  });
});
