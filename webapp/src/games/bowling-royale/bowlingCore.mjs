// Bowling Royale: deterministic local rules and lane simulation. Presentation,
// animation, networking and persistence belong outside this module.
// Ten-pin scoring source: https://bowl.com/keeping-score
export const LANE = Object.freeze({
  width: 1.054,
  length: 19.16,
  pinDeckZ: 18.288,
  ballRadius: .108,
  pinRadius: .058
});
const PIN_SPACE = .3048;
export const PIN_LAYOUT = Object.freeze(Array.from({ length: 4 }, (_, row) =>
  Array.from({ length: row + 1 }, (_, column) => Object.freeze({
    id: row * (row + 1) / 2 + column + 1,
    x: (column - row / 2) * PIN_SPACE,
    z: LANE.pinDeckZ + row * PIN_SPACE * Math.sqrt(3) / 2
  }))
).flat());
export const FULL_RACK = (1 << PIN_LAYOUT.length) - 1;
const FRAME_COUNT = 10;
const bit = (id) => 1 << (id - 1);
const sum = (values) => values.reduce((total, value) => total + value, 0);
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const remainingPins = (mask) => {
  let n = 0;
  for (let bits = mask; bits; bits &= bits - 1) n++;
  return n;
};
const checkMask = (mask) => {
  if (!Number.isInteger(mask) || mask < 0 || mask > FULL_RACK) {
    throw new RangeError('Invalid standing pin mask');
  }
};

function frameComplete(frameIndex, rolls) {
  if (frameIndex < FRAME_COUNT - 1) return rolls[0] === 10 || rolls.length === 2;
  if (rolls.length < 2) return false;
  return rolls[0] === 10 || rolls[0] + rolls[1] === 10 ? rolls.length === 3 : true;
}

function resetTenthRack(rolls) {
  if (rolls.length === 1) return rolls[0] === 10;
  return rolls.length === 2 && (rolls[0] === 10 ? rolls[1] === 10 : rolls[0] + rolls[1] === 10);
}

function rollSymbols(frameIndex, rolls) {
  return rolls.map((count, i) => {
    const freshRack = i === 0 || (frameIndex === 9 && (
      (i === 1 && rolls[0] === 10) || (i === 2 && (rolls[1] === 10 || rolls[0] !== 10))
    ));
    if (count === 10 && freshRack) return 'X';
    if (i === 1 && rolls[0] !== 10 && rolls[0] + count === 10) return '/';
    if (frameIndex === 9 && i === 2 && rolls[0] === 10 && rolls[1] !== 10 &&
        rolls[1] + count === 10) return '/';
    return count === 0 ? '–' : String(count);
  });
}

// Unresolved strike/spare totals stay null, even if a later frame is visible.
export function scoreBowlingFrames(frames = []) {
  const rollsAfter = frames.flat();
  let cursor = 0;
  let sumThroughFrame = 0;
  let stackResolved = true;
  return Array.from({ length: FRAME_COUNT }, (_, frameIndex) => {
    const rolls = Array.isArray(frames[frameIndex]) ? frames[frameIndex] : [];
    cursor += rolls.length;
    const complete = frameComplete(frameIndex, rolls);
    let subtotal = null;
    if (complete) {
      if (frameIndex === 9) {
        subtotal = sum(rolls);
      } else {
        const bonusCount = rolls[0] === 10 ? 2 : sum(rolls) === 10 ? 1 : 0;
        const bonus = rollsAfter.slice(cursor, cursor + bonusCount);
        if (bonus.length === bonusCount) subtotal = sum(rolls) + sum(bonus);
      }
    }
    if (subtotal === null) stackResolved = false;
    if (stackResolved) sumThroughFrame += subtotal;
    return {
      rolls: [...rolls], symbols: rollSymbols(frameIndex, rolls), subtotal,
      total: stackResolved ? sumThroughFrame : null,
      pending: complete && subtotal === null, complete
    };
  });
}

const DEFAULT_PLAYERS = [{ id: 'player', name: 'You' }, { id: 'ai', name: 'AI' }];
export function createBowlingMatch({ players = DEFAULT_PLAYERS } = {}) {
  if (!Array.isArray(players) || players.length < 1 || players.length > 4) {
    throw new RangeError('Bowling expects one to four players');
  }
  const ids = new Set();
  const playerStates = players.map((player) => {
    if (typeof player?.id !== 'string' || !player.id.trim() || ids.has(player.id)) {
      throw new TypeError('Bowler IDs must be unique non-empty strings');
    }
    ids.add(player.id);
    return {
      id: player.id, name: typeof player.name === 'string' && player.name.trim() ? player.name : player.id,
      frames: Array.from({ length: FRAME_COUNT }, () => []), score: 0
    };
  });
  return {
    players: playerStates, activePlayer: 0, frameIndex: 0, complete: false, winner: null, leaders: [],
    standingPins: 10, standingMask: FULL_RACK, deliveryCount: 0
  };
}

function advanceDelivery(match, knockedCount, remainderMask) {
  if (match.complete) throw new Error('Bowling match has ended');
  const { activePlayer, frameIndex } = match;
  const player = match.players[activePlayer];
  const frameRolls = [...player.frames[frameIndex], knockedCount];
  const frames = player.frames.map((rolls, index) => index === frameIndex ? frameRolls : rolls);
  const scoreRows = scoreBowlingFrames(frames);
  const score = scoreRows.reduce((last, row) => row.total ?? last, 0);
  const players = match.players.map((p, index) => index === activePlayer ? { ...p, frames, score } : p);
  const frameDone = frameComplete(frameIndex, frameRolls);
  const lastSeat = activePlayer === players.length - 1;
  const complete = frameDone && lastSeat && frameIndex === 9;
  const standingMask = complete ? remainderMask
    : frameDone || (frameIndex === 9 && resetTenthRack(frameRolls)) ? FULL_RACK
    : remainderMask;
  const highScore = Math.max(...players.map((p) => p.score));
  const leaders = complete ? players.filter((p) => p.score === highScore).map((p) => p.id) : [];
  return {
    ...match, players,
    activePlayer: frameDone && !complete ? (activePlayer + 1) % players.length : activePlayer,
    frameIndex: frameDone && lastSeat && !complete ? frameIndex + 1 : frameIndex,
    complete, winner: leaders.length === 1 ? leaders[0] : null, leaders,
    standingPins: remainingPins(standingMask), standingMask, deliveryCount: match.deliveryCount + 1
  };
}

// Scalar scoring entry for tests or recorded/pinfall-only games. The playable
// scene should prefer commitBowlingDelivery so spare masks follow actual hits.
export function applyBowlingRoll(match, count) {
  if (!Number.isInteger(count) || count < 0 || count > match.standingPins) {
    throw new RangeError('Roll exceeds the standing rack');
  }
  let remainder = match.standingMask;
  for (let i = 0; i < count; i++) remainder &= remainder - 1;
  return advanceDelivery(match, count, remainder);
}

export function commitBowlingDelivery(match, result) {
  const { standingMask, knockedCount, knockedIds, inputStandingMask } = result ?? {};
  checkMask(standingMask);
  if (inputStandingMask !== match.standingMask || (standingMask & ~match.standingMask) !== 0 ||
      knockedCount !== remainingPins(match.standingMask & ~standingMask) ||
      !Array.isArray(knockedIds) || knockedIds.length !== knockedCount ||
      new Set(knockedIds).size !== knockedCount ||
      knockedIds.some((id) => !Number.isInteger(id) || id < 1 || id > 10 ||
        !(match.standingMask & bit(id)) || (standingMask & bit(id)))) {
    throw new RangeError('Delivery does not match the current rack');
  }
  if (result.matchDeliveryCount != null && result.matchDeliveryCount !== match.deliveryCount) {
    throw new RangeError('Delivery was prepared for a different turn');
  }
  return advanceDelivery(match, knockedCount, standingMask);
}

export function bowlingCareerTelemetry(match, playerId) {
  if (!match?.complete) return null;
  const player = match.players.find((entry) => entry.id === playerId);
  if (!player) return null;
  return {
    score: player.score, pins: sum(player.frames.flat()),
    strikes: player.frames.filter((rolls) => rolls[0] === 10).length,
    spares: player.frames.filter((rolls) => rolls[0] !== 10 && sum(rolls.slice(0, 2)) === 10).length,
    framesPlayed: player.frames.length
  };
}

function readControl(value, fallback, low, high) {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value)) throw new TypeError('Bowling controls must be finite numbers');
  return clamp(value, low, high);
}
const STEP = 1 / 240;
const SAMPLE_STEPS = 8;
const MAX_TIME = 6.4;
const PIN_DAMPING = Math.exp(-2.15 * STEP);
const PIN_MASS = 1.6;
const BALL_MASS = 6.8;

function writeSample(path, t, ball) {
  path.push({ t, x: ball.x, z: ball.z });
}

function topplingRadius(pin, t) {
  const age = pin.downAt == null ? 0 : clamp((t - pin.downAt) / .19, 0, 1);
  return LANE.pinRadius + .064 * age;
}

// Continuous fixed-step positions and sphere/cylinder impulse contacts on the
// pin deck. A fallen pin's larger projected contact is an arcade approximation
// of a tumbling 3D pin, not a separate randomized scoring outcome.
export function simulateBowlingRoll(input = {}, standingMask = FULL_RACK) {
  checkMask(standingMask);
  const start = readControl(input.start, 0, -1, 1) * .385;
  const aim = readControl(input.aim, .26, -1, 1) * .625;
  const power = readControl(input.power, .68, 0, 1);
  const spin = readControl(input.spin, 0, -1, 1);
  const speed = 4.6 + 5.7 * power;
  const ball = { x: start, z: 0, vx: 0, vz: speed, mass: BALL_MASS, radius: LANE.ballRadius };
  const pins = PIN_LAYOUT.filter((pin) => standingMask & bit(pin.id))
    .map((pin) => ({ ...pin, vx: 0, vz: 0, mass: PIN_MASS, downAt: null, impulse: 0 }));
  const ballPath = [];
  const pinEvents = [];
  let remainder = standingMask;
  let touchedDeck = false;
  let gutter = false;
  let gutterSide = 0;
  let gutterTime = null;
  let ballFinished = false;
  let stoppedAt = 0;
  let lastImpact = 0;
  const limit = LANE.width / 2 + .035;
  const settledPin = (pin, t, x, z, impulse) => {
    if (!pin.id || pin.downAt !== null) return;
    pin.impulse += impulse;
    if (pin.impulse < .67) return;
    pin.downAt = t;
    remainder &= ~bit(pin.id);
    const magnitude = Math.hypot(x, z) || 1;
    pinEvents.push({ id: pin.id, t, x: pin.x, z: pin.z, dx: x / magnitude, dz: z / magnitude });
    lastImpact = t;
  };
  const collide = (a, b, t) => {
    const dx = b.x - a.x, dz = b.z - a.z;
    const totalRadius = (a.id ? topplingRadius(a, t) : a.radius) + topplingRadius(b, t);
    const distance2 = dx * dx + dz * dz;
    if (distance2 >= totalRadius * totalRadius || distance2 < 1e-10) return false;
    const distance = Math.sqrt(distance2);
    const nx = dx / distance, nz = dz / distance;
    const inverseA = 1 / a.mass, inverseB = 1 / b.mass;
    const relativeSpeed = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (relativeSpeed < -.018) {
      const impulse = -(1 + (a.id ? .61 : .43)) * relativeSpeed / (inverseA + inverseB);
      a.vx -= impulse * inverseA * nx;
      a.vz -= impulse * inverseA * nz;
      b.vx += impulse * inverseB * nx;
      b.vz += impulse * inverseB * nz;
      settledPin(a, t, -nx, -nz, impulse);
      settledPin(b, t, nx, nz, impulse);
    }
    const overlap = (totalRadius - distance) * .68 / (inverseA + inverseB);
    if (!a.id || a.downAt !== null) {
      a.x -= overlap * inverseA * nx;
      a.z -= overlap * inverseA * nz;
    }
    if (b.downAt !== null) {
      b.x += overlap * inverseB * nx;
      b.z += overlap * inverseB * nz;
    }
    return relativeSpeed < -.018;
  };
  writeSample(ballPath, 0, ball);
  for (let step = 1; step <= Math.round(MAX_TIME / STEP); step++) {
    const t = step * STEP;
    if (!ballFinished) {
      if (!gutter && !touchedDeck) {
        const before = ball.x;
        ball.z += ball.vz * STEP;
        const progress = ball.z / LANE.pinDeckZ;
        ball.x = start + (aim - start) * progress + spin * .192 * (progress ** 4);
        ball.vx = (ball.x - before) / STEP;
        if (Math.abs(ball.x) >= LANE.width / 2 - .018) {
          gutter = true;
          gutterTime = t;
          gutterSide = Math.sign(ball.x);
        }
      } else {
        ball.z += ball.vz * STEP;
        if (gutter) {
          ball.x += clamp(gutterSide * .635 - ball.x, -.8 * STEP, .8 * STEP);
        } else {
          ball.x += ball.vx * STEP;
          ball.vz *= .99965;
          ball.vx *= .9993;
          if (Math.abs(ball.x) > limit) {
            gutter = true; gutterTime = t; gutterSide = Math.sign(ball.x);
          }
        }
      }
      if (!gutter) {
        for (const pin of pins) {
          if (pin.z < LANE.length + .15 && Math.abs(pin.x) < limit + .22 && collide(ball, pin, t)) {
            touchedDeck = true;
          }
        }
      }
      if (ball.z > LANE.length + .26 || ball.vz < .14) {
        ballFinished = true;
        stoppedAt = t;
      }
      if (step % SAMPLE_STEPS === 0 || ballFinished) writeSample(ballPath, t, ball);
    }
    for (const pin of pins) {
      pin.x += pin.vx * STEP;
      pin.z += pin.vz * STEP;
      pin.vx *= PIN_DAMPING;
      pin.vz *= PIN_DAMPING;
      if (Math.abs(pin.x) > limit && pin.downAt === null) {
        settledPin(pin, t, Math.sign(pin.x), 0, .67);
      }
      if (Math.abs(pin.x) > limit + .22 || pin.z > LANE.length + .42 || pin.z < LANE.pinDeckZ - .69) {
        pin.vx = 0;
        pin.vz = 0;
      }
    }
    if (touchedDeck) {
      for (let i = 0; i < pins.length; i++) {
        for (let j = i + 1; j < pins.length; j++) {
          if (Math.abs(pins[i].x) <= limit + .22 && Math.abs(pins[j].x) <= limit + .22 &&
              pins[i].z <= LANE.length + .42 && pins[j].z <= LANE.length + .42) {
            collide(pins[i], pins[j], t);
          }
        }
      }
    }
    if (ballFinished && t >= Math.max(stoppedAt + .15, lastImpact + .56)) {
      return {
        inputStandingMask: standingMask, matchDeliveryCount: input.matchDeliveryCount,
        knockedCount: pinEvents.length, knockedIds: pinEvents.map(({ id }) => id),
        standingMask: remainder, ballPath, pinEvents, duration: t, gutter: gutter && !touchedDeck, gutterTime
      };
    }
  }
  return {
    inputStandingMask: standingMask, matchDeliveryCount: input.matchDeliveryCount,
    knockedCount: pinEvents.length, knockedIds: pinEvents.map(({ id }) => id),
    standingMask: remainder, ballPath, pinEvents, duration: MAX_TIME, gutter: gutter && !touchedDeck, gutterTime
  };
}

function seededUnit(seed) {
  let n = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 1;
  n = (n ^ 0x9e3779b9) >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}

export function planBowlingAi({ standingMask = FULL_RACK, seed = 1, difficulty = 'normal' } = {}) {
  checkMask(standingMask);
  const tune = difficulty === 'pro' ? { spread: .11, power: .91 }
    : difficulty === 'easy' ? { spread: .58, power: .61 } : { spread: .30, power: .77 };
  const unit = seededUnit(seed);
  const side = seededUnit(seed + 21) < .5 ? 1 : -1;
  const rack = PIN_LAYOUT.filter((pin) => standingMask & bit(pin.id));
  // Pick a genuine standing pin for a spare; mirror the opening pocket.
  const mean = sum(rack.map((pin) => pin.x)) / Math.max(1, rack.length);
  const closest = rack.reduce((picked, pin) =>
    !picked || Math.abs(mean - pin.x) < Math.abs(mean - picked.x) ? pin : picked, null);
  const spin = standingMask === FULL_RACK ? side * (difficulty === 'easy' ? .20 : .44) : 0;
  const ideal = standingMask === FULL_RACK ? side * .155 : closest?.x ?? 0;
  const targetAim = (ideal - spin * .192) / .625;
  const controls = {
    start: standingMask === FULL_RACK ? -side * .38 : clamp((closest?.x ?? 0) / .385, -.9, .9),
    aim: clamp(targetAim + (unit - .5) * tune.spread, -.91, .91),
    power: clamp(tune.power + (seededUnit(seed + 37) - .5) * .17, .40, 1),
    spin
  };
  if (difficulty !== 'pro') return controls;
  // The expert considers a bounded set of real deliveries and then executes the
  // exact selected controls under the same collision solver as the player.
  let best = controls, bestCount = -1;
  for (const shift of [0, -.06, .06, -.12, .12, -.18, .18]) {
    const candidate = { ...controls, aim: clamp(controls.aim + side * shift, -.91, .91) };
    const { knockedCount } = simulateBowlingRoll(candidate, standingMask);
    if (knockedCount > bestCount) { best = candidate; bestCount = knockedCount; }
    if (knockedCount === rack.length) break;
  }
  return best;
}
