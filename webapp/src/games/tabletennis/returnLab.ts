import {
  advance,
  createMatch,
  neutralInput,
  setInput,
  type Input,
  type Shot
} from './engine';
import { advanceBall } from '../../../../shared/tabletennis/physics.js';

type Point = { x: number; z: number };
export type Pace = 'guided' | 'match';
type Feed = { shot: Shot; power: number; incoming: Point; ring: Point };
export const RADIUS = 0.235;
const STEP = 1 / 240;
function feed(
  shot: Shot,
  power: number,
  x: number,
  z: number,
  edge: number,
  depth: number
): Feed {
  return { shot, power, incoming: { x, z }, ring: { x: edge, z: -depth } };
}
// Coordinates are in metres, viewed from the receiver's end. Each pair
// changes the incoming angle and the target independently.
export const FEEDS = [
  feed('drive', 0.2, -0.22, 0.8, 0.38, 0.83),
  feed('drive', 0.24, 0.22, 0.8, -0.38, 0.83),
  feed('backspin', 0.3, -0.27, 0.54, -0.4, 0.53),
  feed('backspin', 0.32, 0.27, 0.54, 0.4, 0.53),
  feed('topspin', 0.48, -0.34, 0.96, 0.43, 1.03),
  feed('topspin', 0.5, 0.34, 0.96, -0.43, 1.03),
  feed('smash', 0.73, 0.4, 0.89, 0.38, 0.68),
  feed('smash', 0.74, -0.4, 0.89, -0.38, 0.68)
];
const allBalls = () => FEEDS.map((_, index) => index);
type Stage =
  'ready' | 'preview' | 'incoming' | 'outgoing' | 'result' | 'complete';
export type Attempt = {
  index: number;
  bounce: Point | null;
  score: 0 | 1 | 3;
  feedback: string;
};

function prepare(index: number, time: number, eventId: number) {
  // A one-return trial uses the existing legal-bounce and point rules.
  // Its dead-ball interval gives us time to show where the return landed.
  const state = createMatch(
    { ai: false, firstServer: 1 },
    {
      kind: 'defend',
      name: 'Return Lab',
      detail: '',
      goal: 2,
      attempts: 2,
      tour: 0
    }
  );
  state.time = state.phaseAt = time;
  state.eventId = eventId;
  state.players[1].x = state.ball.x =
    FEEDS[index].incoming.x > 0 ? -0.18 : 0.18;
  return state;
}

function judge(
  index: number,
  bounce: Point | null,
  hit: boolean,
  net: boolean,
  tried: boolean
): Attempt {
  if (!bounce)
    return {
      index,
      bounce,
      score: 0,
      feedback: hit
        ? net
          ? 'Net · try a softer tap'
          : 'Out · aim inside the lines'
        : tried
          ? 'Late · tap a little earlier'
          : 'No swing · tap as the ball arrives'
    };
  const { ring } = FEEDS[index];
  const dx = bounce.x - ring.x,
    dz = bounce.z - ring.z;
  if (Math.hypot(dx, dz) <= RADIUS)
    return { index, bounce, score: 3, feedback: 'On target · +3' };
  const adjust =
    Math.abs(dx) > Math.abs(dz)
      ? dx > 0
        ? 'aim left'
        : 'aim right'
      : dz > 0
        ? 'aim deeper'
        : 'aim shorter';
  return { index, bounce, score: 1, feedback: 'In play · +1 · ' + adjust };
}

/** Local only. One clock feeds the live engine, opponent swing and grading.
 * The slower setting changes wall time, never spin, gravity or reach. */
export class ReturnLab {
  state = prepare(0, 0, 0);
  stage: Stage = 'ready';
  pace: Pace = 'guided';
  order = allBalls();
  attempts: Attempt[] = [];
  private countdown = 0;
  private accumulator = 0;
  private tried = false;
  private before = { ...this.state.ball };

  index = 0;
  get feed() {
    return FEEDS[this.index];
  }
  get total() {
    return this.attempts.reduce((sum, a) => sum + a.score, 0);
  }
  get menu() {
    return this.stage === 'ready' || this.stage === 'complete';
  }
  get misses() {
    return this.attempts.filter((a) => a.score < 3).map((a) => a.index);
  }
  get landing() {
    return this.stage === 'result' ? this.attempts.at(-1)?.bounce : null;
  }

  start(pace: Pace, retry = false) {
    const misses = retry ? this.misses : [];
    this.pace = pace;
    this.order = misses.length ? misses : allBalls();
    this.attempts = [];
    this.accumulator = 0;
    this.next();
  }

  private next() {
    this.index = this.order[this.attempts.length];
    this.stage = 'preview';
    this.countdown = 240;
    this.tried = false;
    this.state = prepare(this.index, this.state.time, this.state.eventId);
  }

  private launch(input: Input) {
    const s = this.state;
    // Start just before the opponent hits a ball already bounced on their
    // half. The engine itself generates the stroke speed, spin and arc.
    s.phase = 'rally';
    s.inputs[0].swing = input.swing;
    Object.assign(s.ball, {
      last: 0,
      bounces: 1,
      serve: false,
      z: -1.22,
      y: this.feed.shot === 'smash' ? 1.26 : 1.04,
      vy: 0.1
    });
    setInput(s, 1, {
      ...neutralInput(),
      autoHit: false,
      swing: 1,
      shot: this.feed.shot,
      power: this.feed.power,
      target: this.feed.incoming
    });
    advance(s, STEP);
    this.stage = 'incoming';
  }

  advance(elapsed: number, input: Input) {
    if (this.menu || !Number.isFinite(elapsed) || elapsed <= 0) return;
    this.accumulator += Math.min(elapsed, 0.25);
    if (this.stage === 'incoming' && input.swing > this.state.inputs[0].swing) {
      this.tried = true;
      setInput(this.state, 0, { ...input, assist: true, autoHit: false });
    }
    while (!this.menu) {
      const slowed =
        this.pace === 'guided' &&
        (this.stage === 'incoming' || this.stage === 'outgoing');
      const delta = STEP * (slowed ? 2.5 : 1);
      if (this.accumulator + 1e-10 < delta) break;
      this.accumulator -= delta;
      const s = this.state;
      if (this.stage === 'preview') {
        s.time += STEP;
        if (--this.countdown === 0) this.launch(input);
        continue;
      }
      if (this.stage === 'result') {
        advance(s, STEP);
        if (--this.countdown === 0) {
          if (this.attempts.length === this.order.length)
            this.stage = 'complete';
          else this.next();
        }
        continue;
      }
      Object.assign(this.before, s.ball);
      advance(s, STEP);
      if (s.phase === 'rally' && s.ball.last === 0) this.stage = 'outgoing';
      if (s.phase !== 'point') continue;
      // Replay just the last 1/240 s on a scratch ball. The live ball has
      // travelled beyond contact by the time advance() returns.
      let bounce: Point | null = null;
      if (s.practice?.score)
        advanceBall(this.before, STEP, (c) => {
          if (!bounce && (c.kind === 'table' || c.kind === 'edge'))
            bounce = { x: c.x, z: c.z };
        });
      this.attempts.push(
        judge(
          this.index,
          bounce,
          s.ball.last === 0,
          s.ball.netTouch,
          this.tried
        )
      );
      this.stage = 'result';
      this.countdown = 240;
    }
  }
}
