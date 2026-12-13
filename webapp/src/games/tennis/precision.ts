import {
  HALF_LENGTH, HALF_WIDTH, SERVICE, canQueueSwing, clamp, side,
  type MatchState, type Seat
} from './engine';
import type { Point } from './courtRead';

export type PrecisionZone = 'left' | 'right' | 'court';
export type PrecisionHold = {
  id: number;
  at: number;
  zone: PrecisionZone;
  point: number;
  fault: boolean;
  placement: Point | null;
};

// One input surface works with every camera. Expand the legal service box
// over the entire pad, then switch to the full singles half for returns.
export function precisionZone(state: MatchState, seat: Seat): PrecisionZone | null {
  if (!canQueueSwing(state, seat)) return null;
  if (state.phase === 'serve')
    return state.players[seat].x * side(seat) > 0 ? 'left' : 'right';
  return 'court';
}

export function validHold(state: MatchState, seat: Seat, hold: PrecisionHold) {
  return state.score.totalPoints === hold.point && !!state.fault === hold.fault &&
    precisionZone(state, seat) === hold.zone;
}

/** Leaving the pad cancels placement unless the pointer comes back before
 * release. Keep a small inset at painted edges and clear the net. */
export function padPoint(zone: PrecisionZone, seat: Seat, u: number, v: number) {
  if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return null;
  const low = zone === 'right' ? 0 : -HALF_WIDTH;
  const high = zone === 'left' ? 0 : HALF_WIDTH;
  const deep = zone === 'court' ? HALF_LENGTH : SERVICE;
  const sign = side(seat);
  return {
    x: sign * clamp(low + u * (high - low), low + .14, high - .14),
    z: -sign * clamp(deep * (1 - v), .9, deep - .14)
  };
}

export function padLocation(zone: PrecisionZone, seat: Seat, point: Point) {
  const offset = zone === 'right' ? 0 : HALF_WIDTH;
  const width = zone === 'court' ? HALF_WIDTH * 2 : HALF_WIDTH;
  return {
    u: clamp((point.x * side(seat) + offset) / width, 0, 1),
    v: clamp(1 + point.z * side(seat) / (zone === 'court' ? HALF_LENGTH : SERVICE), 0, 1)
  };
}

/** Gesture timestamps, not render frames, control pace. */
export function precisionPower(ms: number) {
  return .38 + .62 * clamp((ms - 80) / 660, 0, 1);
}
