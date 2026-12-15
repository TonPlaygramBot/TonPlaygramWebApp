/** Deterministic singles table tennis. Metres, seconds; shared 240 Hz physics. */
import {
  HALF_WIDTH,
  HALF_LENGTH,
  TABLE_HEIGHT,
  BALL_RADIUS,
  GRAVITY,
  NET_HEIGHT,
  NET_CONTACT_X,
  TABLE_GRIP,
  TABLE_RESTITUTION,
  initialScore,
  awardPoint,
  opponent,
  type Seat,
  type Score
} from './rules.js';
import {
  advanceBall,
  ballAtRest,
  downTime,
  gravity,
  type Contact
} from './physics.js';
import { hitsDrillTarget, type ArcadeDrill } from '../racketDrills.js';
export * from './rules.js';
export type Shot = 'drive' | 'topspin' | 'backspin' | 'smash';
export type Input = {
  moveX: number | null;
  moveZ: number | null;
  aim: number;
  power: number;
  shot: Shot;
  swing: number;
  /** Identifies the ball this gesture was made for. Older clients omit it. */
  turnId?: number;
  assist: boolean;
  autoHit: boolean;
  /** Unit heading projected from the actual finger vector, in court coordinates. */
  direction?: { x: number; z: number } | null;
  /** Landing point selected by tapping the opponent's playing surface. */
  target?: { x: number; z: number } | null;
};
export type MatchConfig = {
  ai: boolean;
  difficulty: number;
  gamesToWin: number;
  seed: number;
  upgrades: number[];
  firstServer: Seat;
};
export type MatchState = {
  config: MatchConfig;
  practice?: { drill: ArcadeDrill; score: number; attemptsUsed: number };
  phase: 'serve' | 'toss' | 'rally' | 'point' | 'over';
  time: number;
  remainder: number;
  phaseAt: number;
  turnId: number;
  endsSwapped: boolean;
  players: {
    x: number;
    z: number;
    swingAt: number;
    swingId: number;
    queued: number;
    queuedInput: Input | null;
    hitShot: Shot;
    hitX: number;
    hitY: number;
    hitZ: number;
  }[];
  ball: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    last: Seat;
    bounces: number;
    serve: boolean;
    serveStage: number;
    netTouch: boolean;
    spin: number;
  };
  score: Score;
  inputs: Input[];
  events: { id: number; type: string; seat: Seat; label: string }[];
  eventId: number;
  message: string;
  winner: Seat | null;
  lastPoint: Seat | null;
  rally: number;
  bestRally: number;
  rng: number;
  aiAim: number;
  aiError: number;
  aiThink: number;
  pointCount: number;
  serveInput: Input | null;
  gamePlayTime: number;
  receiverReturns: number;
};
export const side = (seat: Seat, state?: { endsSwapped: boolean }) =>
  (seat === 0 ? 1 : -1) * (state?.endsSwapped ? -1 : 1);
export const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));
export const neutralInput = (): Input => ({
  moveX: null,
  moveZ: null,
  aim: 0,
  power: 0.5,
  shot: 'drive',
  swing: 0,
  assist: true,
  autoHit: true,
  direction: null,
  target: null
});
export function createMatch(
  config: Partial<MatchConfig> = {},
  drill?: ArcadeDrill
): MatchState {
  const c: MatchConfig = {
    ai: true,
    difficulty: 2,
    gamesToWin: 2,
    upgrades: [0, 0, 0],
    seed: 41237,
    firstServer: 0,
    ...config
  };
  c.gamesToWin = [1, 2, 3].includes(c.gamesToWin) ? c.gamesToWin : 2;
  c.difficulty = clamp(
    Number.isFinite(c.difficulty) ? Math.floor(c.difficulty) : 2,
    0,
    2
  );
  c.firstServer = c.firstServer === 1 ? 1 : 0;
  const s: MatchState = {
    config: c,
    ...(drill && { practice: { drill, score: 0, attemptsUsed: 0 } }),
    phase: 'serve',
    time: 0,
    remainder: 0,
    phaseAt: 0,
    turnId: 0,
    endsSwapped: false,
    players: [0, 1].map((n) => ({
      x: 0,
      z: n === 0 ? 1.7 : -1.7,
      swingAt: -10,
      swingId: 0,
      queued: -10,
      queuedInput: null,
      hitShot: 'drive',
      hitX: 0,
      hitY: 1.1,
      hitZ: 0
    })),
    ball: {
      x: 0,
      y: 1.04,
      z: 1.58,
      vx: 0,
      vy: 0,
      vz: 0,
      last: c.firstServer,
      bounces: 0,
      serve: true,
      serveStage: 0,
      netTouch: false,
      spin: 0
    },
    score: initialScore(c.firstServer),
    inputs: [neutralInput(), neutralInput()],
    events: [],
    eventId: 0,
    message: 'Your serve',
    winner: null,
    lastPoint: null,
    rally: 0,
    bestRally: 0,
    rng: c.seed >>> 0,
    aiAim: 0,
    aiError: 0,
    aiThink: 0,
    pointCount: 0,
    serveInput: null,
    gamePlayTime: 0,
    receiverReturns: 0
  };
  if (drill) s.inputs[0].autoHit = false;
  resetPoint(s);
  return s;
}
function rand(s: MatchState) {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng / 4294967296;
}
function event(s: MatchState, type: string, seat: Seat, label: string) {
  s.events.push({ id: ++s.eventId, type, seat, label });
  if (s.events.length > 12) s.events.shift();
}
function clearSwings(s: MatchState) {
  s.players.forEach((p) => {
    p.queued = -10;
    p.queuedInput = null;
  });
}
// One gesture window per incoming ball. The serve toss and the ensuing
// flight share a window, even across a network round trip or a slow serve.
export function canQueueSwing(s: MatchState, seat: Seat) {
  if (s.phase === 'serve') return s.score.server === seat;
  if (s.phase === 'toss') return s.score.server !== seat;
  return s.phase === 'rally' && s.ball.last !== seat;
}

export function queuedReturn(s: MatchState, seat: Seat) {
  return s.phase !== 'serve' && canQueueSwing(s, seat)
    ? s.players[seat].queuedInput
    : null;
}

/** Stamp both keyboard and touch commands, including after rejoining a room. */
export function stampSwing(s: MatchState, seat: Seat, input: Input) {
  input.swing = Math.max(input.swing, s.inputs[seat].swing) + 1;
  input.turnId = s.turnId;
}

export function setInput(s: MatchState, seat: Seat, p: Partial<Input>) {
  if (seat !== 0 && seat !== 1) return;
  const old = s.inputs[seat],
    finite = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  const swing =
    Number.isSafeInteger(p.swing) && p.swing! >= old.swing
      ? p.swing!
      : old.swing;
  const raw = p.direction === undefined ? old.direction : p.direction;
  const target = p.target === undefined ? old.target : p.target;
  const norm =
    raw && Number.isFinite(raw.x) && Number.isFinite(raw.z)
      ? Math.hypot(raw.x, raw.z)
      : 0;
  s.inputs[seat] = {
    moveX:
      p.moveX === undefined
        ? old.moveX
        : p.moveX === null
          ? null
          : clamp(finite(p.moveX, old.moveX ?? 0), -1.12, 1.12),
    moveZ:
      p.moveZ === undefined
        ? (old.moveZ ?? null)
        : p.moveZ === null
          ? null
          : side(seat, s) *
            clamp(
              finite(p.moveZ, old.moveZ ?? side(seat, s) * 1.7) * side(seat, s),
              1.55,
              2.27
            ),
    aim: clamp(finite(p.aim, old.aim), -1, 1),
    power: clamp(finite(p.power, old.power), 0.1, 1),
    shot: ['drive', 'topspin', 'backspin', 'smash'].includes(p.shot || '')
      ? p.shot!
      : old.shot,
    swing,
    assist: typeof p.assist === 'boolean' ? p.assist : old.assist,
    autoHit: typeof p.autoHit === 'boolean' ? p.autoHit : old.autoHit,
    target:
      target &&
      Number.isFinite(target.x) &&
      Math.abs(target.x) <= HALF_WIDTH &&
      Number.isFinite(target.z) &&
      Math.abs(target.z) <= HALF_LENGTH &&
      target.z * side(seat, s) < 0
        ? {
            x: target.x,
            z: -side(seat, s) * Math.max(BALL_RADIUS, Math.abs(target.z))
          }
        : null,
    direction:
      raw && norm > 0.001 && Number.isFinite(norm)
        ? { x: raw.x / norm, z: raw.z / norm }
        : null
  };
  if (swing > old.swing) {
    s.players[seat].swingId = swing;
    if (
      canQueueSwing(s, seat) &&
      (p.turnId === undefined || p.turnId === s.turnId)
    ) {
      s.players[seat].queued = s.time;
      s.players[seat].queuedInput = structuredClone(s.inputs[seat]);
    }
  }
}
function endPoint(
  s: MatchState,
  lastPoint: Seat,
  winner: Seat | null,
  label: string
) {
  s.phase = winner === null ? 'point' : 'over';
  s.phaseAt = s.time;
  s.message = label;
  s.pointCount++;
  s.lastPoint = lastPoint;
  s.winner = winner;
  clearSwings(s);
  event(s, winner === null ? 'point' : 'win', winner ?? lastPoint, label);
}
function finishTrial(s: MatchState, success: boolean, label: string) {
  const practice = s.practice!;
  practice.attemptsUsed++;
  if (success) practice.score++;
  const won = practice.score >= practice.drill.goal;
  const winner = won
    ? 0
    : practice.attemptsUsed >= practice.drill.attempts
      ? 1
      : null;
  endPoint(s, success ? 0 : 1, winner, label);
}
function point(s: MatchState, winner: Seat, label: string) {
  if (s.phase === 'over' || s.phase === 'point') return;
  if (s.practice) {
    if (
      s.practice.drill.kind === 'defend' &&
      s.ball.serve &&
      s.ball.last === 1 &&
      winner === 0
    ) {
      letPoint(s, 'Feed missed · replay');
      return;
    }
    finishTrial(s, s.practice.drill.kind === 'score' && winner === 0, label);
    return;
  }
  const previousGames = s.score.history.length;
  const over = awardPoint(s.score, winner, s.config.gamesToWin);
  if (previousGames !== s.score.history.length) s.gamePlayTime = 0;
  endPoint(s, winner, over ? winner : null, label);
}
function letPoint(s: MatchState, label: string) {
  s.phase = 'point';
  s.phaseAt = s.time;
  s.message = label;
  s.lastPoint = null;
  clearSwings(s);
  event(s, 'let', s.score.server, label);
}
function resetPoint(s: MatchState) {
  const practice = s.practice;
  if (practice) {
    if (practice.drill.kind === 'defend') {
      s.score.server = 1;
      const lane = [0, -1, 1][practice.attemptsUsed % 3];
      s.inputs[1].target = {
        x: lane * (0.26 + 0.06 * practice.drill.tour),
        z: 0.78 + 0.08 * practice.drill.tour
      };
      s.players[1].x = 0;
    } else {
      s.score.server =
        practice.drill.kind === 'score' && practice.attemptsUsed % 2 === 1
          ? 1
          : 0;
    }
  }
  if (s.endsSwapped !== s.score.endsSwapped) {
    s.endsSwapped = s.score.endsSwapped;
    s.players.forEach((p) => {
      p.x = -p.x;
      p.z = -p.z;
    });
  }
  const seat = s.score.server;
  s.phase = 'serve';
  s.phaseAt = s.time;
  s.turnId = s.eventId;
  s.rally = 0;
  s.receiverReturns = 0;
  s.serveInput = null;
  s.message = seat === 0 ? 'Your serve' : 'Opponent serves';
  s.players.forEach((p, n) => {
    p.z = side(n as Seat, s) * 1.7;
    p.x = clamp(p.x, -0.45, 0.45);
  });
  Object.assign(s.ball, {
    x: s.players[seat].x,
    y: 1.04,
    z: side(seat, s) * 1.58,
    vx: 0,
    vy: 0,
    vz: 0,
    last: seat,
    bounces: 0,
    serve: true,
    serveStage: 0,
    netTouch: false,
    spin: 0
  });
  clearSwings(s);
}
// Use the existing two-bounce serve solver for AI singles, including after
// changing ends. Give the receiver a mix of short, deep and body serves.
function planServe(s: MatchState): Input {
  const d = s.config.difficulty;
  const roll = rand(s);
  const receiver = s.players[0].x;
  const lane =
    Math.abs(receiver) > 0.17 && d > 0
      ? -Math.sign(receiver)
      : roll < 0.5
        ? -1
        : 1;
  const x =
    Math.abs(roll - 0.5) < 0.09
      ? receiver * 0.65
      : lane * [0.24, 0.39, 0.54][d];
  const depth = rand(s) < 0.4 ? 0.53 : 0.91 + 0.11 * d;
  return {
    ...neutralInput(),
    target: { x, z: depth * side(0, s) }
  };
}
function toss(s: MatchState) {
  const seat = s.score.server;
  s.serveInput =
    seat === 1 && s.config.ai && s.practice?.drill.kind !== 'defend'
      ? planServe(s)
      : structuredClone(s.players[seat].queuedInput || s.inputs[seat]);
  s.phase = 'toss';
  s.phaseAt = s.time;
  s.ball.vy = 2.15;
  clearSwings(s);
  event(s, 'serve', seat, 'Serve');
  s.turnId = s.eventId;
}
function recordHit(s: MatchState, seat: Seat, input: Input, serve: boolean) {
  const b = s.ball;
  Object.assign(s.players[seat], {
    swingAt: s.time,
    queued: -10,
    queuedInput: null,
    hitShot: input.shot,
    hitX: b.x,
    hitY: b.y,
    hitZ: b.z
  });
  b.last = seat;
  b.bounces = 0;
  b.serve = serve;
  b.serveStage = 0;
  b.netTouch = false;
  s.phase = 'rally';
  s.phaseAt = s.time;
  s.rally++;
  s.bestRally = Math.max(s.rally, s.bestRally);
  s.aiThink = s.time + [0.24, 0.14, 0.07][s.config.difficulty];
  s.aiAim = (rand(s) * 2 - 1) * 0.9;
  s.aiError = (rand(s) * 2 - 1) * [0.18, 0.07, 0.02][s.config.difficulty];
  if (rand(s) < [0.08, 0.035, 0.01][s.config.difficulty])
    s.aiError += (rand(s) > 0.5 ? 1 : -1) * 0.7;
  s.message = serve ? 'Serve' : 'Rally';
  event(s, 'hit', seat, serve ? 'Serve' : input.shot);
  if (!serve) s.turnId = s.eventId;
}
function serve(s: MatchState) {
  const seat = s.score.server,
    b = s.ball,
    i = s.serveInput || s.inputs[seat],
    sign = side(seat, s);
  const target = i.target;
  const heading = target
    ? { x: target.x - b.x, z: target.z - b.z }
    : i.direction || { x: i.aim * 0.16, z: -sign };
  const norm = Math.hypot(heading.x, heading.z),
    pace = 2.4 + clamp(i.power, 0.1, 1) * 2.8;
  b.vx = (heading.x / norm) * pace;
  b.vz = (heading.z / norm) * pace;
  const forwardPace = -b.vz * sign;
  let flight = 0.34;
  if (target) {
    // Solve the two parabolic arcs for a legal first bounce and a second
    // bounce at the tap. Grip and restitution act at the first bounce.
    const end = b.z * sign,
      depth = Math.abs(target.z),
      total = end + depth;
    const rebound = TABLE_RESTITUTION * TABLE_GRIP;
    const height = b.y - TABLE_HEIGHT - BALL_RADIUS;
    const clearance = NET_HEIGHT + 0.035;
    const k = (rebound * height) / (TABLE_GRIP ** 2 * clearance);
    const sum = total + k * depth;
    const root = Math.sqrt(
      Math.max(0, sum ** 2 - 4 * (1 + rebound) * k * depth * end)
    );
    const long = (sum + root) / (2 * (1 + rebound));
    const first = long < end - 0.12 ? long : (sum - root) / (2 * (1 + rebound));
    // Net height above the playing surface fixes the post-bounce forward speed.
    const forward =
      Math.sqrt((GRAVITY * (end - first) * depth) / (2 * clearance)) /
      TABLE_GRIP;
    b.vx = ((target.x - b.x) * forward) / total;
    b.vz = -sign * forward;
    flight = first / forward;
  } else if (forwardPace > 0.5) {
    // Solve both bounces together, while preserving the swipe heading and pace.
    const end = b.z * sign,
      depth = 0.4 + i.power * 0.72;
    const e = TABLE_RESTITUTION * TABLE_GRIP,
      a = 1 + e;
    const c =
      (2 * e * (b.y - TABLE_HEIGHT - BALL_RADIUS) * forwardPace ** 2) / GRAVITY;
    const root = Math.sqrt(Math.max(0, (end + depth) ** 2 - 4 * a * c));
    const distances = [
      (end + depth - root) / (2 * a),
      (end + depth + root) / (2 * a)
    ];
    const distance =
      distances.find((d) => end - d > 0.2 && end - d < HALF_LENGTH - 0.03) ||
      distances[1];
    flight = Math.max(0.08, distance / forwardPace);
  }
  b.vy =
    (TABLE_HEIGHT + BALL_RADIUS - b.y + (GRAVITY * flight * flight) / 2) /
    flight;
  b.spin = 0;
  recordHit(s, seat, i, true);
}
function shot(s: MatchState, seat: Seat) {
  const b = s.ball,
    p = s.players[seat],
    ai = seat === 1 && s.config.ai;
  // An explicit stroke also takes priority over automatic hitting.
  const i = ai ? s.inputs[seat] : p.queuedInput ?? s.inputs[seat];
  if (b.bounces !== 1 || b.last === seat || (b.serve && b.serveStage !== 2))
    return;
  const power = clamp(
    i.power + (seat === 0 ? (s.config.upgrades[1] || 0) * 0.04 : 0),
    0.1,
    1
  );
  const depth =
    i.shot === 'backspin' ? 0.35 + power * 0.45 : 0.45 + power * 0.65;
  const x =
    (i.target?.x ?? i.aim * (i.shot === 'smash' ? 0.65 : 0.61)) +
    (ai ? s.aiError : 0);
  const z = i.target?.z ?? -side(seat, s) * depth;
  const heading = i.target ? null : i.direction;
  // Intersect the swipe ray with the chosen depth. A shallow sideways swipe
  // can still miss, but cannot create an unbounded trajectory.
  const distance = heading
    ? Math.abs(z - b.z) / Math.max(0.5, Math.abs(heading.z))
    : 0;
  const dx = heading ? heading.x * distance : x - b.x;
  const dz = heading ? heading.z * distance : z - b.z;
  const length = Math.hypot(dx, dz);
  const pace =
    (i.shot === 'backspin' ? 2.5 : 3) + power * (i.shot === 'smash' ? 9 : 7);
  b.spin = i.shot === 'topspin' ? 0.85 : i.shot === 'backspin' ? -0.75 : 0;
  const g = gravity(b);
  let flight = Math.max(0.15, length / pace);
  const netFraction = -b.z / dz;
  // Lift only a shot that passes over the net and has room to land beyond
  // it. A near-parallel swipe can otherwise send flight time to infinity as
  // the endpoint approaches the net. Taps already keep this radius clear.
  if (
    netFraction > 0 &&
    netFraction < 1 &&
    Math.abs(b.x + dx * netFraction) <= NET_CONTACT_X &&
    Math.abs(b.z + dz) >= BALL_RADIUS - 1e-9
  ) {
    const base =
      b.y * (1 - netFraction) + (TABLE_HEIGHT + BALL_RADIUS) * netFraction;
    const clearance = TABLE_HEIGHT + NET_HEIGHT + BALL_RADIUS + 0.035;
    flight = Math.max(
      flight,
      Math.sqrt(
        Math.max(
          0,
          (2 * (clearance - base)) / (g * netFraction * (1 - netFraction))
        )
      )
    );
  }
  b.vx = dx / flight;
  b.vz = dz / flight;
  b.vy =
    (TABLE_HEIGHT + BALL_RADIUS - b.y + (g * flight * flight) / 2) / flight;
  recordHit(s, seat, i, false);
}
function contact(s: MatchState, c: Contact) {
  if (c.kind === 'net') {
    event(s, 'net', s.ball.last, 'Net contact');
    return;
  }
  if (c.kind === 'table' || c.kind === 'edge') {
    const b = s.ball,
      landed: Seat = c.z * side(0, s) >= 0 ? 0 : 1;
    event(
      s,
      'bounce',
      landed,
      c.kind === 'edge' ? 'Top edge · in' : 'Table bounce'
    );
    if (s.phase !== 'rally') return;
    if (b.serve) {
      if (b.serveStage >= 2) {
        point(s, b.last, 'Second bounce');
        return;
      }
      if (landed !== (b.serveStage === 0 ? b.last : opponent(b.last))) {
        point(s, opponent(b.last), 'Service fault');
        return;
      }
      b.serveStage++;
      if (b.serveStage === 2) {
        b.bounces = 1;
        if (b.netTouch) {
          letPoint(s, 'Let · serve again');
          return;
        }
      }
    } else {
      if (b.bounces >= 1) {
        point(s, b.last, 'Second bounce');
        return;
      }
      if (landed === b.last) {
        point(s, opponent(b.last), 'Wrong side of the table');
        return;
      }
      b.bounces = 1;
      if (
        s.score.expedite &&
        b.last !== s.score.server &&
        ++s.receiverReturns >= 13
      ) {
        point(s, b.last, 'Expedite · 13 returns');
        return;
      }
    }
    if (b.bounces === 1 && b.last === 0 && landed === 1 && s.practice) {
      const { drill, score } = s.practice;
      if (drill.kind === 'target') {
        const hit = hitsDrillTarget(
          drill,
          score,
          (c.x * side(0, s)) / HALF_WIDTH,
          Math.abs(c.z) / HALF_LENGTH
        );
        finishTrial(s, hit, hit ? 'Target hit' : 'Outside the target');
        return;
      }
      if (drill.kind === 'defend' && !b.serve) {
        finishTrial(s, true, 'Return landed');
        return;
      }
    }
    if (b.bounces === 1 && b.vy === 0) point(s, b.last, 'Unreturned');
  } else if (s.phase === 'rally') {
    point(
      s,
      s.ball.bounces === 1 ? s.ball.last : opponent(s.ball.last),
      c.kind === 'side'
        ? 'Vertical side · out'
        : s.ball.bounces === 1
          ? 'Unreturned'
          : s.ball.serve
            ? 'Service fault'
            : 'Out'
    );
  }
}
function shortAngle(s: MatchState) {
  return (
    s.rally >= 4 &&
    s.config.difficulty > 0 &&
    Math.abs(s.ball.x) > 0.35 &&
    Math.abs(s.ball.z) < 1.24 &&
    s.aiAim > 0.53
  );
}

// On a rising ball, wait briefly for a stronger contact only while the
// projected point remains within reach. Never risk losing a fast wide ball
// or waiting for an apex outside the playable area.
function waitForRise(s: MatchState) {
  const b = s.ball,
    p = s.players[1];
  if (s.config.difficulty === 0 || b.vy <= 0 || b.y >= 1.12 || shortAngle(s))
    return false;
  const t = Math.min(0.065, b.vy / gravity(b));
  const z = (b.z + b.vz * t) * side(1, s);
  return (
    t > 1 / 240 && z > 0.8 && z < 1.72 && Math.abs(p.x - (b.x + b.vx * t)) < 0.3
  );
}

// Select once at contact. aiAim and aiError are drawn once per incoming
// stroke, so waiting for a better height never rolls a new execution error.
function planReturn(s: MatchState) {
  const b = s.ball,
    p = s.players[1],
    other = s.players[0];
  const d = s.config.difficulty,
    input = s.inputs[1];
  const stretched = Math.abs(p.x - b.x) > 0.29;
  // When the receiver has centred, vary between the wings and playing
  // behind their recovery. A ball met wide opens up the short diagonal.
  const open =
    Math.abs(other.x) > 0.13 ? -Math.sign(other.x) : s.aiAim < 0 ? -1 : 1;
  input.direction = null;
  input.target = null;
  input.aim = d === 0 ? s.aiAim : open * (d === 2 ? 0.92 : 0.68);
  input.power = [0.3, 0.55, 0.85][d];
  if (stretched || (b.y < 1 && (b.spin < 0 || Math.abs(other.z) > 1.92))) {
    input.shot = 'backspin';
    input.aim *= stretched ? 0.58 : 0.88;
    input.power *= 0.65;
  } else if (b.y >= 1.12 && d === 2) {
    input.shot = 'smash';
  } else if (shortAngle(s)) {
    input.shot = 'backspin';
    input.power = d === 2 ? 0.62 : 0.45;
    input.target = {
      x: -Math.sign(b.x) * (d === 2 ? 0.71 : 0.67),
      z: side(0, s) * (0.15 + 0.14 * (s.aiAim - 0.53))
    };
  } else if (b.y > 0.9 && (b.vy <= 0 || s.aiAim < -0.42)) {
    input.shot = 'drive';
  } else {
    input.shot = 'topspin';
  }
}

function withinPaddleDepth(
  b: MatchState['ball'],
  playerZ: number,
  sign: number
) {
  const depth = b.z * sign;
  const gap = Math.abs(playerZ - b.z);
  if (depth > 0.78) return depth < 2.15 && gap < 0.9;
  // A short, legal serve can bounce twice on the receiver's half before
  // reaching the normal strike zone. Allow a 10 cm stretch over the table
  // on descent only if the next bounce leaves no room for a normal swing.
  if (!b.serve || b.serveStage !== 2 || b.vy >= 0 || gap >= 1 || depth <= 0.55)
    return false;
  const remaining = downTime(b.y, b.vy, TABLE_HEIGHT + BALL_RADIUS, gravity(b));
  // A wide serve running off the sideline remains an ordinary chase.
  return (
    Math.abs(b.x + b.vx * remaining) <= HALF_WIDTH &&
    depth + b.vz * sign * remaining <= 0.78 + BALL_RADIUS
  );
}

function movePlayers(s: MatchState, dt: number) {
  const b = s.ball;
  for (const seat of [0, 1] as Seat[]) {
    const p = s.players[seat],
      input = s.inputs[seat],
      ai = seat === 1 && s.config.ai;
    const incoming = b.last !== seat && s.phase === 'rally',
      sign = side(seat, s);
    // Reaction time applies to the approach and the swing, including
    // balls already travelling directly towards the waiting paddle.
    if (ai && incoming && s.time < s.aiThink) continue;
    let target = input.moveX ?? p.x;
    if (ai || input.assist) {
      const t = Math.max(0, Math.min(0.45, (sign * 1.22 - b.z) / (b.vz || 1)));
      target = incoming ? b.x + b.vx * t : 0;
    }
    const speed = ai
      ? [2.2, 3.1, 4][s.config.difficulty]
      : 2.8 + (s.config.upgrades[0] || 0) * 0.22;
    p.x = clamp(
      p.x + clamp(target - p.x, -speed * dt, speed * dt),
      -1.12,
      1.12
    );
    const targetZ =
      input.assist || ai
        ? sign * (incoming ? clamp(b.z * sign + 0.48, 1.55, 2.27) : 1.7)
        : (input.moveZ ?? p.z);
    p.z += clamp(targetZ - p.z, -speed * dt, speed * dt);
    // A slow legal serve can take longer than a second. Consume the
    // latest command at contact; let, point and fault discard it.
    const queued = p.queuedInput != null;
    if (
      incoming &&
      withinPaddleDepth(b, p.z, sign) &&
      b.y > TABLE_HEIGHT + 0.03 &&
      b.y < 1.8 &&
      Math.abs(p.x - b.x) <
        0.37 + (seat === 0 ? (s.config.upgrades[2] || 0) * 0.025 : 0)
    ) {
      if (b.bounces === 1 && (ai || input.autoHit || queued)) {
        if (ai) {
          if (waitForRise(s)) continue;
          planReturn(s);
        }
        shot(s, seat);
      }
      // Early gestures are buffered; the paddle only strikes after a legal bounce.
    }
  }
}
function step(s: MatchState, dt: number) {
  if (s.phase === 'over' && ballAtRest(s.ball)) return;
  s.time += dt;
  if (s.phase === 'point' || s.phase === 'over') {
    advanceBall(s.ball, dt, (c) => contact(s, c));
    if (s.phase !== 'over' && s.time - s.phaseAt >= 1.25) resetPoint(s);
    return;
  }
  if (s.phase === 'serve') {
    const server = s.score.server;
    s.ball.x = clamp(s.players[server].x, -0.55, 0.55);
    if (
      (server === 1 && s.config.ai && s.time - s.phaseAt > 0.9) ||
      s.players[server].queuedInput != null
    )
      toss(s);
    return;
  }
  s.gamePlayTime += dt;
  if (
    !s.score.expedite &&
    s.gamePlayTime >= 600 &&
    s.score.points[0] + s.score.points[1] < 18
  ) {
    s.score.expedite = true;
    s.score.expediteServer = s.score.server;
    s.score.expediteBase = s.score.points[0] + s.score.points[1];
    letPoint(s, 'Expedite · same serve');
    return;
  }
  if (s.phase === 'toss') {
    s.ball.y += s.ball.vy * dt - (GRAVITY * dt * dt) / 2;
    s.ball.vy -= GRAVITY * dt;
    if (s.ball.vy < 0 && s.ball.y <= 0.98) {
      s.ball.y = 0.98;
      serve(s);
    }
    return;
  }
  advanceBall(s.ball, dt, (c) => contact(s, c));
  if (s.phase !== 'rally') return;
  const b = s.ball;
  const missedEnd =
    b.bounces === 0 && b.z * side(b.last, s) < -HALF_LENGTH - BALL_RADIUS;
  if (missedEnd || Math.abs(b.z) > 4 || Math.abs(b.x) > 3.2) {
    point(
      s,
      b.bounces === 1 ? b.last : opponent(b.last),
      b.bounces === 1 ? 'Unreturned' : b.serve ? 'Service fault' : 'Out'
    );
    return;
  }
  movePlayers(s, dt);
}
export function advance(s: MatchState, elapsed: number) {
  if (!Number.isFinite(elapsed) || elapsed <= 0) return;
  s.remainder += Math.min(elapsed, 0.1);
  const dt = 1 / 240;
  while (s.remainder + 1e-12 >= dt) {
    s.remainder -= dt;
    step(s, dt);
  }
  if (Math.abs(s.remainder) < 1e-12) s.remainder = 0;
}
