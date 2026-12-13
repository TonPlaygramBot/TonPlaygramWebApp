// Keep FPS throttling separate from animation time. Throttle carry is scheduling
// credit, not elapsed time: adding it to animation delta speeds up low-FPS phones.
export function createSnakeFrameClock() {
  let lastTick = null;
  let lastRender = null;
  let carry = 0;

  return {
    reset() {
      lastTick = null;
      lastRender = null;
      carry = 0;
    },
    next(now, frameRate) {
      if (!Number.isFinite(now)) return null;
      const fps = Number.isFinite(frameRate) ? Math.max(30, frameRate) : 60;
      const interval = 1000 / fps;
      if (lastTick === null) {
        lastTick = lastRender = now;
        return 0;
      }
      carry = Math.min(carry + Math.max(0, now - lastTick), interval * 2);
      lastTick = now;
      if (carry + 0.0001 < interval) return null;
      carry = Math.max(0, carry - interval * Math.floor((carry + 0.0001) / interval));
      const delta = Math.min(0.2, Math.max(0, now - lastRender) / 1000);
      lastRender = now;
      return delta;
    }
  };
}
