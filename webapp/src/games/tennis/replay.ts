import {
  GRAVITY,
  createMatch,
  side,
  type MatchState,
  type Seat,
  type Surface
} from './engine';
import { launchSpeed } from './courtRead';

export const AI_LEVELS = ['Club', 'Tour', 'Pro'] as const;

/** Exhibition uses the same existing policies as the shared engine. Tournament
 * drills, online seats and the strength of an already struck ball never change. */
export function setExhibitionLevel(s: MatchState, level: number) {
  if (
    s.drill ||
    !s.config.ai ||
    s.phase === 'over' ||
    !Number.isInteger(level) ||
    !AI_LEVELS[level]
  )
    return false;
  s.config.difficulty = level;
  return true;
}

type Pose = { x: number; z: number; swingAt: number; queued: number };
type Sample = {
  t: number;
  phase: MatchState['phase'];
  at: number;
  players: Pose[];
  ball: MatchState['ball'];
  stroke: string;
  rally: number;
  speed: number | null;
};
export type Highlight = {
  frames: Sample[];
  surface: Surface;
  server: Seat;
  shots: number;
  winner: Seat;
  reason: string;
  point: number;
  duration: number;
};
const WINDOW = 12;
const HZ = 24;
const MAX_FRAMES = WINDOW * HZ + 48;

/** Record public motion only, with no references to the live snapshot.
 * Keep the longest completed exchange and a bounded tail of the current one. */
export class RallyRecorder {
  private frames: Sample[] = [];
  private event = -1;
  private point = -1;
  private server: Seat = 0;
  best: Highlight | null = null;

  record(s: MatchState) {
    const ending = s.phase === 'point' || s.phase === 'over';
    if (s.phase !== 'rally' && s.phase !== 'toss' && !ending) {
      this.frames.length = 0;
      return;
    }
    if (ending && (!this.frames.length || this.point + 1 !== s.pointCount))
      return;
    let prev = this.frames.at(-1);
    if (prev && s.time <= prev.t) return;
    // A disconnection or skipped point must not invent a long, continuous play.
    if (
      prev &&
      (s.time - prev.t > 0.55 ||
        (!ending && (this.point !== s.pointCount || prev.rally > s.rally)))
    ) {
      this.frames.length = 0;
      if (ending) return;
      prev = undefined;
    }
    if (!prev) {
      this.point = s.pointCount;
      this.server = s.score.server;
    } else if (
      !ending &&
      prev.phase === s.phase &&
      this.event === s.eventId &&
      s.time - prev.t < 1 / HZ - 1e-6
    )
      return;
    this.event = s.eventId;
    const shot =
      s.phase === 'toss'
        ? 'Toss'
        : s.ball.serve
          ? 'Serve'
          : s.message === 'Rally'
            ? 'Drive'
            : s.message;
    this.frames.push({
      t: s.time,
      at: ending ? s.time : s.phaseAt,
      phase: s.phase,
      players: s.players.map(({ x, z, swingAt, queued }) => ({
        x,
        z,
        swingAt,
        queued
      })),
      ball: { ...s.ball },
      stroke: ending ? prev!.stroke : shot,
      rally: s.rally,
      speed: launchSpeed(s)
    });
    while (
      this.frames.length > MAX_FRAMES ||
      s.time - this.frames[0].t > WINDOW
    )
      this.frames.shift();
    if (!ending) return;
    const frames = this.frames;
    this.frames = [];
    const duration = s.time - frames[0].t;
    if (
      s.lastPoint === null ||
      !s.rally ||
      duration < 0.45 ||
      s.rally < (this.best?.shots ?? 0)
    )
      return;
    this.best = {
      frames,
      surface: s.config.surface,
      server: this.server,
      shots: s.rally,
      winner: s.lastPoint,
      point: s.pointCount,
      reason: s.message.split(' · ')[0],
      duration
    };
  }
}

/** Render-only cursor. Playback never calls advance, emits events, alters
 * server inputs or writes results. Seeks interpolate between recorded poses. */
export class RallyPlayback {
  readonly state: MatchState;
  elapsed = 0;
  rate = 0.5;
  playing = true;
  index = 0;
  get done() {
    return this.elapsed >= this.clip.duration;
  }
  get sample() {
    return this.clip.frames[this.index];
  }

  constructor(readonly clip: Highlight) {
    this.state = createMatch({ surface: clip.surface, ai: false });
    this.state.score.server = clip.server;
    this.seek(0);
  }

  seek(time: number) {
    if (!Number.isFinite(time)) return;
    this.elapsed = Math.max(0, Math.min(time, this.clip.duration));
    if (this.done) this.playing = false;
    const f = this.clip.frames;
    const t = this.done ? f[f.length - 1].t : f[0].t + this.elapsed;
    while (this.index > 0 && f[this.index].t > t) this.index--;
    while (this.index + 1 < f.length && f[this.index + 1].t <= t) this.index++;
    const a = this.sample,
      b = f[this.index + 1] ?? a;
    const k = a === b ? 0 : (t - a.t) / (b.t - a.t);
    const s = this.state;
    s.phase = a.phase;
    s.phaseAt = a.at;
    s.time = t;
    s.rally = a.rally;
    Object.assign(s.ball, a.ball);
    s.ball.x += (b.ball.x - a.ball.x) * k;
    s.ball.y += (b.ball.y - a.ball.y) * k;
    s.ball.z += (b.ball.z - a.ball.z) * k;
    // Between snapshots of a single uninterrupted flight account for the
    // arc's height. Across a bounce, net or new strike keep both endpoints.
    if (
      a.phase === 'rally' &&
      a.rally === b.rally &&
      a.ball.bounces === b.ball.bounces &&
      a.ball.netTouch === b.ball.netTouch
    ) {
      s.ball.y += 0.5 * GRAVITY * (t - a.t) * (b.t - t);
      s.ball.vy -= GRAVITY * (t - a.t);
    }
    for (let i = 0; i < 2; i++) {
      const p = s.players[i],
        before = a.players[i],
        after = b.players[i];
      p.x = before.x + (after.x - before.x) * k;
      p.z = before.z + (after.z - before.z) * k;
      p.swingAt = before.swingAt;
      p.queued = before.queued;
    }
  }

  toggle() {
    if (this.done) this.seek(0);
    this.playing = !this.playing;
  }

  tick(dt: number) {
    if (this.playing && dt > 0) this.seek(this.elapsed + dt * this.rate);
  }
}

/** A small court in the same orientation as the 3D view, including seat two. */
export function overhead(x: number, z: number, seat: Seat) {
  return { x: 32 + z * side(seat) * 2, y: 16 - x * side(seat) * 2 };
}
