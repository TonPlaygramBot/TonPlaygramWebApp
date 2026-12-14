import { clamp, reviewActive, side, type Input, type MatchState, type Seat } from './engine';
import type { Point } from './courtRead';

// The movement packet takes world X and a positive distance from the net.
// setInput applies the seat sign to depth. The HUD always faces the net.
export const LATERAL_LIMIT = 5.2;
export const BACK_LIMIT = 13.3;
export const NET_LIMIT = 1.8;
export function runTarget(seat: Seat, u: number, v: number): Point | null {
  if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
  const sign = side(seat);
  return {
    x: (clamp(u, 0, 1) * 2 - 1) * LATERAL_LIMIT * sign,
    z: clamp(v * BACK_LIMIT, NET_LIMIT, BACK_LIMIT) * sign
  };
}

export function runLocation(seat: Seat, point: Point) {
  return {
    u: clamp(.5 + point.x * side(seat) / (2 * LATERAL_LIMIT), 0, 1),
    v: clamp(point.z * side(seat) / BACK_LIMIT, 0, 1)
  };
}

export function canRun(state: MatchState, seat: Seat) {
  return !reviewActive(state) && (state.phase === 'rally' ||
    ((state.phase === 'serve' || state.phase === 'toss') && state.score.server !== seat));
}

type Destination = {
  point: number;
  fault: number;
  attempt?: number;
  seat: Seat;
  target: Point;
};

// A released tap must survive until the next simulation or room sync. Keep its
// destination for this point only, independent of the pointer handling shots.
export class Footwork {
  private destination: Destination | null = null;
  private pointer: number | null = null;

  reset(input: Input) {
    this.pointer = null;
    this.destination = null;
    input.moveX = input.moveZ = null;
  }

  target(state: MatchState, seat: Seat) {
    const d = this.destination;
    return d && d.seat === seat && d.point === state.score.totalPoints &&
      d.attempt === state.drill?.attemptsUsed && d.fault === state.fault && canRun(state, seat)
      ? d.target : null;
  }

  sync(state: MatchState, seat: Seat, input: Input) {
    if (this.destination && (input.assist || !this.target(state, seat))) this.reset(input);
  }

  start(state: MatchState, seat: Seat, input: Input, pointer: number, target: Point | null) {
    this.sync(state, seat, input);
    if (input.assist || this.pointer !== null || !canRun(state, seat) || !target) return false;
    this.pointer = pointer;
    this.destination = {
      point: state.score.totalPoints, attempt: state.drill?.attemptsUsed,
      fault: state.fault, seat, target
    };
    this.update(state, seat, input, pointer, target, false);
    return true;
  }

  update(state: MatchState, seat: Seat, input: Input, pointer: number, target: Point | null, release: boolean) {
    this.sync(state, seat, input);
    if (pointer !== this.pointer || !this.destination) return;
    if (target) {
      this.destination.target = target;
      input.moveX = target.x;
      input.moveZ = Math.abs(target.z);
    }
    if (release) this.pointer = null;
  }

  cancel(state: MatchState, seat: Seat, input: Input, pointer: number) {
    if (this.pointer !== pointer) return;
    // Null input leaves the last engine destination intact. On interruption
    // explicitly stop at the player's current position.
    const player = state.players[seat];
    this.update(state, seat, input, pointer, { x: player.x, z: player.z }, true);
  }
}
