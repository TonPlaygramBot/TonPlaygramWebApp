// Shared client/server simulation. Coordinates use the table apothem as one
// unit and velocities are in units per second. Snapshots are plain JSON.
export const PUCK_RADIUS = 0.044;
export const MALLET_RADIUS = 0.091;
const CONTACT = PUCK_RADIUS + MALLET_RADIUS;
const TICK = 1 / 120;
const STALL_TICKS = 8 / TICK;
const MAX_SPEED = 3.6;
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const tables = new Map();

// Seat zero faces +Z. tangent = (+nz, -nx). The two-player table has
// two goal edges plus solid rails at x = ±half.
export function tableEdges(count) {
  if (!Number.isInteger(count) || count < 2 || count > 6) throw new RangeError('Expected 2–6 seats');
  if (!tables.has(count)) {
    const half = count === 2 ? 0.62 : Math.tan(Math.PI / count);
    const goal = Math.min(0.38, half * 0.52);
    const edges = Array.from({ length: count }, (_, i) => {
      const angle = (2 * Math.PI * i) / count;
      const nx = Math.abs(Math.sin(angle)) < 1e-12 ? 0 : Math.sin(angle);
      const nz = Math.abs(Math.cos(angle)) < 1e-12 ? 0 : Math.cos(angle);
      return Object.freeze({ x: nx, z: nz, nx, nz, half, goal });
    });
    tables.set(count, Object.freeze(edges));
  }
  return tables.get(count);
}

export function createElimination(count, lives = 3) {
  const edges = tableEdges(count);
  if (!Number.isSafeInteger(lives) || lives < 1) throw new RangeError('Expected positive integer lives');
  const state = {
    count,
    lives,
    seats: edges.map(({ nx, nz }) => ({
      x: nx * 0.73,
      z: nz * 0.73,
      remaining: lives,
      forfeited: false
    })),
    puck: { x: 0, z: 0, vx: 0, vz: 0 },
    impacts: 0,
    lastImpact: null,
    quiet: 0,
    winner: null,
    round: 0,
    lastGoal: null,
    lastForfeit: false,
    cooldown: 0,
    carry: 0,
    rally: 0
  };
  serve(state, edges);
  return state;
}

// The same round always serves to the same surviving sector on either peer.
function serve(state, edges) {
  let i = state.round % state.count;
  while (!state.seats[i].remaining) i = (i + 1) % state.count;
  const { nx, nz } = edges[i];
  const offset = (((state.round * 7 + 3) % 11) - 5) * 0.071;
  state.puck.vx = nx * 1.38 + nz * offset;
  state.puck.vz = nz * 1.38 - nx * offset;
}

// Settle only after all pending departures in an online room have been
// accounted for. A lone disconnected player must reconnect before winning.
export function settleElimination(state) {
  const alive = state.seats.filter((seat) => seat.remaining > 0);
  if (alive.length === 1) {
    state.winner = state.seats.indexOf(alive[0]);
    state.carry = 0;
  }
}

// Closing a gate while the puck is in flight is not a shot. Preserve its
// velocity, contact counters, rally, fractional tick and any serve countdown.
export function forfeitElimination(state, i, deferSettlement = false) {
  if (state.winner !== null || !Number.isInteger(i) || !state.seats[i]?.remaining) return false;
  state.seats[i].remaining = 0;
  state.seats[i].forfeited = true;
  state.round++;
  state.lastGoal = i;
  state.lastForfeit = true;
  if (!deferSettlement) settleElimination(state);
  return true;
}

function concede(state, i) {
  state.seats[i].remaining--;
  state.round++;
  state.lastGoal = i;
  state.lastForfeit = false;
  state.rally = 0;
  state.quiet = 0;
  const p = state.puck;
  p.x = p.z = p.vx = p.vz = 0;
  settleElimination(state);
  if (state.winner === null) state.cooldown = 0.85;
}

// A perfectly parallel path can bounce forever between closed boards
// or idle mallets. After eight seconds without an active strike, apply
// a small tangential deflection at the next actual contact only.
function impact(state, kind, nx, nz, active = false) {
  state.impacts++;
  state.lastImpact = kind;
  if (active) state.quiet = 0;
  if (state.quiet < STALL_TICKS) return;
  state.quiet = 0;
  const spin = state.impacts % 2 === 0 ? 0.36 : -0.36;
  state.puck.vx += nz * spin;
  state.puck.vz -= nx * spin;
}

function moveMallet(state, i, edge, target) {
  const { nx, nz, half } = edge;
  const seat = state.seats[i],
    p = state.puck;
  const direct = Number.isFinite(target?.x) && Number.isFinite(target?.z);
  let forward, lateral, speed;
  if (direct) {
    // A pointer can travel offscreen under capture. Bound inputs before
    // transforming to keep even an extreme drag finite.
    const x = clamp(target.x, -2, 2),
      z = clamp(target.z, -2, 2);
    forward = x * nx + z * nz;
    lateral = x * nz - z * nx;
    speed = 3.5;
  } else {
    // Short prediction window, then commit to an interception. Differing
    // reach and anticipation prevent perfect tracking by every opponent.
    const depth = p.x * nx + p.z * nz;
    const approach = p.vx * nx + p.vz * nz;
    const side = p.x * nz - p.z * nx;
    const phase = (i * 3 + state.round) % 5;
    const intercept = approach > 0.05 && depth > 0.12 && Math.abs(side) < edge.goal + 0.24;
    const lead = intercept ? 0.042 + phase * 0.014 : 0;
    lateral = side * (intercept ? 0.91 : 0.19) + lead * (p.vx * nz - p.vz * nx);
    lateral += 0.067 * Math.sin(state.rally * TICK * 4 + i + state.round);
    forward = intercept ? 0.54 + phase * 0.03 : 0.74;
    speed = 1.02 + phase * 0.11;
  }
  // Erode each convex playing sector by a mallet and a puck diameter
  // along the boards, and by the contact radius along shared boundaries.
  // Even at full reach another mallet or a rail cannot pin the puck.
  const limit = 1 - MALLET_RADIUS - 2 * PUCK_RADIUS - 0.01;
  const margin = (CONTACT + 0.005) * Math.hypot(1, half);
  if (direct && state.count > 2) {
    // Project onto the sloped divider when a drag crosses sectors. A
    // depth-first clamp would pull the handle into the apex on side swipes.
    const outside = Math.abs(lateral) + margin - half * forward;
    if (outside > 0) forward += (half * outside) / (1 + half * half);
  }
  forward = clamp(forward, state.count === 2 ? CONTACT + 0.005 : 0.29, limit);
  const extent = state.count === 2 ? half - (1 - limit) : forward * half - margin;
  lateral = clamp(lateral, -extent, extent);
  const dx = forward * nx + lateral * nz - seat.x;
  const dz = forward * nz - lateral * nx - seat.z;
  const k = Math.min(1, (speed * TICK) / Math.hypot(dx, dz));
  seat.x += dx * k;
  seat.z += dz * k;
  if (state.cooldown > 0) return;

  const rx = p.x - seat.x,
    rz = p.z - seat.z;
  const distance = Math.hypot(rx, rz);
  if (distance >= CONTACT) return;
  const ux = distance ? rx / distance : -nx;
  const uz = distance ? rz / distance : -nz;
  p.x = seat.x + ux * CONTACT;
  p.z = seat.z + uz * CONTACT;
  const closing = ((dx * k) / TICK - p.vx) * ux + ((dz * k) / TICK - p.vz) * uz;
  if (closing > 0) {
    p.vx += 2 * closing * ux;
    p.vz += 2 * closing * uz;
    impact(state, 'hit', ux, uz, Math.hypot(dx, dz) * k > 0.001);
  }
}

function resolveRails(state, edges, startX, startZ) {
  const p = state.puck;
  if (state.count === 2 && Math.abs(p.x) > edges[0].half - PUCK_RADIUS) {
    const sign = Math.sign(p.x);
    p.x = sign * (edges[0].half - PUCK_RADIUS);
    p.vx = -sign * Math.abs(p.vx);
    impact(state, 'post', sign, 0);
  }
  // At an acute triangle vertex correcting one rail can move the puck
  // across the neighbouring plane. Repeat only for such corner contacts.
  for (let pass = 0; pass < 12; pass++) {
    let touched = false;
    for (let i = 0; i < edges.length; i++) {
      const { nx, nz, goal } = edges[i];
      const over = p.x * nx + p.z * nz - (1 - PUCK_RADIUS);
      if (over <= 1e-10) continue;
      if (state.seats[i].remaining) {
        // A glancing shot can pass the post during one tick. Test the
        // tangent at first rail contact, before the overshoot.
        const dx = p.x - startX,
          dz = p.z - startZ;
        const travel = dx * nx + dz * nz;
        const back = travel >= over ? over / travel : 0;
        const side = (p.x - back * dx) * nz - (p.z - back * dz) * nx;
        if (Math.abs(side) <= goal - PUCK_RADIUS) {
          concede(state, i);
          return;
        }
      }
      p.x -= nx * over;
      p.z -= nz * over;
      const velocity = p.vx * nx + p.vz * nz;
      if (velocity > 0) {
        impact(state, 'post', nx, nz);
        p.vx -= 2 * velocity * nx;
        p.vz -= 2 * velocity * nz;
      }
      touched = true;
    }
    if (!touched || state.count !== 3) break;
  }
}

function tick(state, edges, targets) {
  const p = state.puck,
    startX = p.x,
    startZ = p.z;
  if (state.cooldown <= 0) {
    // At most .03 units of travel per step, below one puck radius.
    state.rally++;
    state.quiet++;
    if (Math.hypot(p.vx, p.vz) < 0.01) {
      // A head-on match of mallet and puck velocities can cancel motion.
      const angle = state.rally * 0.00271 + state.round;
      p.vx += 0.48 * Math.cos(angle);
      p.vz += 0.48 * Math.sin(angle);
    }
    const speed = Math.hypot(p.vx, p.vz);
    const scale = clamp(speed, 1.1, MAX_SPEED) / (speed || 1);
    p.vx *= scale;
    p.vz *= scale;
    p.x += p.vx * TICK;
    p.z += p.vz * TICK;
  }
  for (let i = 0; i < edges.length; i++) {
    if (state.seats[i].remaining) moveMallet(state, i, edges[i], targets?.[i]);
  }
  if (state.cooldown > 0) {
    state.cooldown -= TICK;
    if (state.cooldown < 1e-9) {
      state.cooldown = 0;
      serve(state, edges);
    }
    return;
  }
  resolveRails(state, edges, startX, startZ);
  const speed = Math.hypot(p.vx, p.vz);
  if (speed > MAX_SPEED) {
    p.vx *= MAX_SPEED / speed;
    p.vz *= MAX_SPEED / speed;
  }
}

export function stepElimination(state, dtSeconds, targets) {
  if (state.winner !== null || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return state;
  const edges = tableEdges(state.count);
  state.carry += Math.min(0.25, dtSeconds);
  while (state.carry + 1e-10 >= TICK && state.winner === null) {
    state.carry -= TICK;
    if (state.carry < 1e-10) state.carry = 0;
    tick(state, edges, targets);
  }
  return state;
}
