import {
  createMatch,
  HALF_WIDTH,
  neutralInput,
  setInput,
  stepMatch,
  clamp,
  type MatchState,
  type Surface
} from './engine';
import { courtPlacement, lineCall } from '../../../../shared/tennis/court';
import { advanceBall } from '../../../../shared/tennis/physics';
import { launchSpeed, type Point } from './courtRead';

export const SERVES = 8;
export const OUTER = 1.05;
export const BULL = 0.42;

// Each pair trains the same location from both sides of the baseline.
const placements = [
  ['Body', 2.06, 3.9],
  ['Wide', 3.05, 4.6],
  ['Centre line', 1.07, 5.15],
  ['Short angle', 3.04, 3.1]
] as const;
export function goalFor(index: number) {
  const [name, lateral, depth] = placements[Math.floor(index / 2)];
  return { name, x: index % 2 ? lateral : -lateral, z: -depth };
}

export type ServeResult = {
  mark: Point | null;
  kind: 'Bullseye' | 'On target' | 'In' | 'Fault' | 'Let';
  points: number;
  tip: string;
  speed: number;
};
type Sound = 'serve' | 'bounce' | 'hit' | 'bull' | 'fault' | 'done';
export function scoreLanding(
  target: Point,
  serverX: number,
  mark: Point | null,
  clippedNet: boolean,
  speed: number
): ServeResult {
  if (!mark)
    return { mark, kind: 'Fault', points: 0, tip: 'Net · aim deeper', speed };
  const call = lineCall(mark.x, mark.z, 0, true, serverX);
  const dx = target.x - mark.x,
    dz = target.z - mark.z;
  const distance = Math.hypot(dx, dz);
  const direction =
    Math.abs(dx) > Math.abs(dz)
      ? dx > 0
        ? 'right'
        : 'left'
      : dz < 0
        ? 'deeper'
        : 'shorter';
  if (!call.in) {
    const tip =
      call.line === 'Centre service line'
        ? 'Serve diagonally ' + (serverX > 0 ? 'left' : 'right')
        : call.line === 'Service line'
          ? 'Long · release earlier'
          : 'Aim inside the sideline';
    return { mark, kind: 'Fault', points: 0, tip, speed };
  }
  if (clippedNet)
    return {
      mark,
      kind: 'Let',
      points: 0,
      tip: 'Net cord · repeat this serve',
      speed
    };
  if (distance <= BULL + 1e-9)
    return { mark, kind: 'Bullseye', points: 100, tip: 'Centre hit', speed };
  const hit = distance <= OUTER + 1e-9;
  return {
    mark,
    kind: hit ? 'On target' : 'In',
    points: hit ? 50 : 10,
    tip: 'Aim ' + direction,
    speed
  };
}

/** A separate local practice ball. Live matches, career, score and the
 * online input stream never enter this object. All units are court metres. */
export class ServeChallenge {
  readonly results: ServeResult[] = [];
  state: MatchState;
  target = goalFor(0);
  aim: Point = { x: -1.6, z: -3.2 };
  feedback: ServeResult | null = null;
  score = 0;
  streak = 0;
  bestStreak = 0;
  speed = 0;
  done = false;
  paused = false;
  private heldAt: number | null = null;
  private releaseLevel = 0.5;
  private wait = 0;
  private accumulator = 0;
  constructor(
    readonly surface: Surface,
    private sound?: (kind: Sound) => void
  ) {
    this.state = createMatch({ surface, ai: false });
  }
  get ready() {
    return (
      !this.done &&
      !this.paused &&
      !this.feedback &&
      this.state.phase === 'serve'
    );
  }
  get holding() {
    return this.heldAt !== null;
  }
  // Travel from short to long and back. The green band places a perfectly
  // aimed shot within the 42 cm bullseye. Later pairs move faster.
  meter(now: number) {
    if (this.heldAt === null) return 0;
    const sweep = 1460 - 140 * Math.floor(this.results.length / 2);
    return 1 - Math.abs(((Math.max(0, now - this.heldAt) / sweep) % 2) - 1);
  }
  aimAt(x: number, z: number) {
    if (!this.ready || this.holding) return false;
    const point = courtPlacement(x, z, 0);
    if (!point) return false;
    this.aim = point;
    return true;
  }
  begin(now: number) {
    if (!this.ready || this.holding || !Number.isFinite(now)) return false;
    this.heldAt = now;
    return true;
  }
  cancel() {
    this.heldAt = null;
  }
  suspend() {
    this.paused = true;
    this.cancel();
  }
  release(now: number) {
    if (
      !this.ready ||
      this.heldAt === null ||
      !Number.isFinite(now) ||
      now < this.heldAt
    ) {
      this.cancel();
      return false;
    }
    const power = this.meter(now);
    this.releaseLevel = power;
    this.cancel();
    setInput(this.state, 0, {
      ...neutralInput(),
      swing: 1,
      power: 0.35 + 0.65 * power,
      placement: {
        x: this.aim.x,
        z: clamp(this.aim.z - (power - 0.5) * 4.2, -11.8, -0.75)
      }
    });
    // Accept this input exactly once, including when two taps fall in one display frame.
    stepMatch(this.state);
    return true;
  }
  private finish(result: ServeResult) {
    if (this.feedback) return;
    this.feedback = result;
    this.wait = 1.55;
    this.state.phase = 'point';
    this.state.phaseAt = this.state.time;
    if (result.mark) this.sound?.('bounce');
    if (result.kind === 'Let') return;
    // If the intended location was good, correct the timing rather than
    // telling the player to move a crosshair that is already on target.
    if (
      result.points < 100 &&
      result.mark &&
      Math.hypot(this.aim.x - this.target.x, this.aim.z - this.target.z) <=
        BULL &&
      Math.abs(this.releaseLevel - 0.5) > 0.1
    ) {
      result.tip =
        this.releaseLevel < 0.5
          ? 'Low meter · release in green'
          : 'High meter · release in green';
    }
    this.results.push(result);
    this.score += result.points;
    this.streak = result.points >= 50 ? this.streak + 1 : 0;
    this.bestStreak = Math.max(this.streak, this.bestStreak);
    if (result.points >= 50)
      this.sound?.(result.points === 100 ? 'bull' : 'hit');
    if (!result.points) this.sound?.('fault');
  }
  private resetBall() {
    const n = this.results.length;
    if (n === SERVES) {
      this.done = true;
      this.sound?.('done');
      return;
    }
    this.state = createMatch({ surface: this.surface, ai: false });
    if (n % 2) {
      for (const p of this.state.players) p.x = p.targetX = -p.x;
      this.state.ball.x *= -1;
    }
    this.aim = { x: n % 2 ? 1.6 : -1.6, z: -3.2 };
    this.target = goalFor(n);
    this.feedback = null;
    this.speed = 0;
  }
  advance(seconds: number) {
    if (this.done || this.paused || !Number.isFinite(seconds) || seconds <= 0)
      return;
    const dt = 1 / 120;
    this.accumulator += Math.min(1, seconds);
    while (this.accumulator >= dt - 1e-9 && !this.done) {
      this.accumulator -= dt;
      const s = this.state;
      if (s.phase === 'serve' || s.phase === 'toss') {
        stepMatch(s, dt);
        if (this.state.phase === 'rally') {
          this.speed = launchSpeed(s) ?? 0;
          this.sound?.('serve');
        }
        continue;
      }
      s.time += dt;
      if (this.feedback) {
        advanceBall(s.ball, dt, this.surface);
        this.wait -= dt;
        if (this.wait <= 0) this.resetBall();
        continue;
      }
      // The shared solver reports the exact impact before rebound. Scoring
      // uses the first contact only, with the same footprint and let rule.
      advanceBall(s.ball, dt, this.surface, {
        net: (letCandidate) => {
          if (!letCandidate)
            this.finish(
              scoreLanding(this.target, s.players[0].x, null, false, this.speed)
            );
        },
        bounce: ({ x, z }) => {
          this.finish(
            scoreLanding(
              this.target,
              s.players[0].x,
              { x, z },
              s.ball.netTouch,
              this.speed
            )
          );
        }
      });
    }
  }
}
