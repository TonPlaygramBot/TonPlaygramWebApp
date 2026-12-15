import {
  BALL_RADIUS, GRAVITY, canQueueSwing, reviewActive, shotPlan, side,
  type Input, type MatchState, type Seat
} from './engine';
import { NET_HALF_WIDTH, groundTime, lineCall } from '../../../../shared/tennis/court';

export type Point = { x: number; z: number };

/** A rejoined match may have acknowledged shots before this page was mounted. */
export function nextSwingId(state: MatchState, seat: Seat, pending: number) {
  return Math.max(pending, state.players[seat].swingId) + 1;
}

/** Suppress the landing hint if the ball must first deflect off the net.
 * Use only public ball motion. No opponent input or line verdict is shown. */
export function incomingBounce(state: MatchState, seat: Seat) {
  const b = state.ball;
  if (state.phase !== 'rally' || b.bounces || b.last === seat ||
      reviewActive(state) || b.vz * side(seat) <= 0) return null;
  const t = groundTime(b), net = -b.z / b.vz;
  if (net > 0 && net <= t && Math.abs(b.x + b.vx * net) < NET_HALF_WIDTH &&
      b.y + b.vy * net - GRAVITY * net * net / 2 < .98 + BALL_RADIUS) return null;
  const x = b.x + b.vx * t, z = b.z + b.vz * t;
  if (z * side(seat) <= 0 || !Number.isFinite(x + z + t)) return null;
  return { x, z, seconds: t };
}

/** The exact service origin is known. In a rally use the player's current
 * anticipated contact as an estimate until the game resolves the strike. */
export function placementGuide(state: MatchState, seat: Seat, gesture: Input | null) {
  if (reviewActive(state)) return null;
  const p = state.players[seat];
  const serving = state.score.server === seat &&
    (state.phase === 'serve' || state.phase === 'toss');
  if (!serving && (state.phase !== 'rally' || state.ball.last === seat)) return null;
  const input = serving && state.phase === 'toss' ? state.serveInput :
    (canQueueSwing(state,seat) && gesture) || (p.queued > state.time ? p.queuedInput : null);
  if (!input) return null;
  const approaching = Math.hypot(state.ball.x - p.x, state.ball.z - p.z) > 2;
  const start = approaching ? { x:p.targetX, z:p.targetZ - side(seat)*.35 } : state.ball;
  const {x,z} = shotPlan(state,seat,input,serving,start);
  if (!Number.isFinite(x + z)) return null;
  return {x,z,inside:lineCall(x,z,seat,serving,p.x).in};
}

/** Use the actual launch velocity at the most recent hit. Stop reporting a
 * launch speed once the ball changes velocity at the net or on the court. */
export function launchSpeed(state: MatchState) {
  const b=state.ball;
  if(state.phase!=='rally'||b.netTouch||b.bounces||reviewActive(state))return null;
  const vy=b.vy+GRAVITY*Math.max(0,state.time-state.phaseAt);
  const kmh=Math.round(3.6*Math.hypot(b.vx,b.vz,vy));
  return kmh>0 && Number.isFinite(kmh)?kmh:null;
}
