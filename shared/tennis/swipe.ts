import { clamp, side, type Seat, type Shot } from './engine.js';

type Sample = { x: number; y: number; time: number };
export type Swipe = {
  width: number;
  start: Sample;
  samples: Sample[];
  aimOrigin: { x: number; y: number };
  styleMotion: { x: number; y: number; speedPx: number };
};
const WINDOW_MS = 120;
const AIM_SPAN = 0.1;
const TAP_SLOP = 0.008;
export const TAP_POWER = 0.1;

export function beginSwipe(
  x: number,
  y: number,
  time: number,
  width: number
): Swipe {
  const start = { x, y, time };
  return {
    width: Math.max(1, width),
    start,
    samples: [start],
    aimOrigin: { x, y },
    styleMotion: { x, y, speedPx: 0 }
  };
}

export function sampleSwipe(swipe: Swipe, x: number, y: number, time: number) {
  if (![x, y, time].every(Number.isFinite)) return;
  const samples = swipe.samples;
  const last = samples[samples.length - 1];
  if (time < last.time) return;
  // Measure heading over the last finger-width of travel. A pause before
  // lifting can soften the shot without erasing the direction of the stroke.
  const dx = x - swipe.aimOrigin.x,
    dy = y - swipe.aimOrigin.y;
  const distance = Math.hypot(dx, dy),
    span = swipe.width * AIM_SPAN;
  if (distance > span) {
    swipe.aimOrigin.x = x - (dx * span) / distance;
    swipe.aimOrigin.y = y - (dy * span) / distance;
  }
  if (time === last.time) samples[samples.length - 1] = { x, y, time };
  else samples.push({ x, y, time });
  // Retain one point before the window so sparse pointer events interpolate.
  while (samples.length > 2 && samples[1].time < time - WINDOW_MS)
    samples.shift();
  // A stationary release may reduce pace but must not change stroke type.
  // Accumulate small pointer steps until they exceed normal tap jitter.
  const motion = swipe.styleMotion;
  if (Math.hypot(x - motion.x, y - motion.y) > swipe.width * TAP_SLOP) {
    swipe.styleMotion = { x, y, speedPx: readSwipe(swipe).speed * swipe.width };
  }
}

/** Screen widths/second, independent of device pixel ratio and frame rate.
 * A stationary hold adds no power; a flick after a hold still uses its speed.
 */
export function readSwipe(
  swipe: Swipe,
  now = swipe.samples[swipe.samples.length - 1].time
) {
  const samples = swipe.samples;
  const last = samples[samples.length - 1];
  now = Math.max(last.time, now);
  const from = Math.max(samples[0].time, now - WINDOW_MS);
  let start = last;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i],
      b = samples[i + 1];
    if (a.time <= from && b.time >= from) {
      const t = (from - a.time) / Math.max(1, b.time - a.time);
      start = {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        time: from
      };
      break;
    }
  }
  const distance = Math.hypot(last.x - start.x, last.y - start.y) / swipe.width;
  const speed =
    distance < TAP_SLOP ? 0 : (distance * 1000) / Math.max(16, now - from);
  const power =
    TAP_POWER +
    (1 - TAP_POWER) * Math.pow(clamp((speed - 0.25) / 3.75, 0, 1), 0.8);
  const dx = last.x - swipe.aimOrigin.x,
    dy = last.y - swipe.aimOrigin.y;
  const length = Math.hypot(dx, dy);
  const aimed = length > swipe.width * TAP_SLOP;
  return {
    speed,
    power,
    dx: aimed ? dx / length : 0,
    dy: aimed ? dy / length : 0
  };
}

export function swipeShot(swipe: Swipe): Shot {
  const end = swipe.samples[swipe.samples.length - 1];
  const dy = (end.y - swipe.start.y) / swipe.width;
  // A long, slow upward gesture deliberately lobs; a fast upward flick drives topspin.
  if (dy < -0.27 && swipe.styleMotion.speedPx / swipe.width < 1.5) return 'lob';
  if (dy < -0.07) return 'topspin';
  if (dy > 0.07) return 'slice';
  return 'flat';
}

export function screenAim(fraction: number, seat: Seat) {
  return clamp((fraction - 0.5) * 2, -1, 1) * side(seat);
}
