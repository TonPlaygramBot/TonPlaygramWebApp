// Short, local rounds of foam tag. A player invitation activates the game.
// All clocks and random streams belong to the attempt for replay and pause.
import { clearPath } from './arcadePhysics.mjs';
import { nearbyActors } from './crowdSim.mjs';

const sight = 4.6;
const reach = 1.65;
const playerId = -1;

function random(b) {
  b.seed = (Math.imul(b.seed, 1664525) + 1013904223) >>> 0;
  return b.seed / 4294967296;
}

function createBrain(a, seed) {
  const b = {
    mode: 'observe', target: /** @type {number | null} */ (null),
    x: a.x, z: a.z, moving: false, looking: false, heading: -a.yaw,
    seed: (seed ^ Math.imul(a.id + 1, 0x9e3779b1)) >>> 0,
    next: 0, rest: 0, playerRest: 0, warned: 0, brace: 0, defending: false,
    response: /** @type {'press'|'jab'|'feint'|'mist'|undefined} */ (undefined),
    lastCue: -1, challenge: 0, answered: -1
  };
  b.next = random(b) * .32;
  return b;
}

/** @typedef {ReturnType<typeof createBrain>} ArcadeBrain */

function available(s, actor) {
  return actor.visible !== false && !actor.hidden && !actor.held && !actor.paired &&
    actor.id !== s.duel.partner && actor.id !== s.contact?.ownerId && actor.state !== 'surrender' &&
    actor.duel && actor.duel.health > 0 && !actor.duel.reach;
}

function reset(b, mode) {
  b.mode = mode;
  b.looking = b.moving = b.defending = false;
  b.target = null;
  b.warned = 0;
}

// Never store a live target reference. A sound directs attention to the
// effect itself, and a lost visual contact cannot start a tag.
function look(a, b, point) {
  b.looking = true;
  b.heading = Math.atan2(point.x - a.x, a.z - point.z);
}

function destination(b, x, z) {
  b.moving = true;
  b.x = x;
  b.z = z;
}

// Personal memory is triggered by a resolved tag, never by equipping a
// prop or by a noisy effect at the other end of the gathering.
function readChallenge(s, a, b, dt) {
  b.challenge = Math.max(0, b.challenge - dt);
  if (a.faction !== 'police' || !s.tour || s.tour.walking) return;
  if (s.contact?.risk || s.contact?.respite || a.duel.painted) {
    b.challenge = 0;
    b.answered = -1;
    return;
  }
  const cues = s.duel.effects;
  for (let i = cues.length - 1; i >= 0; i--) {
    const e = cues[i];
    if (e.age > dt + 1e-6 || e.target !== a.id || e.author !== playerId || e.id === b.lastCue ||
        e.kind === 'bloom' || e.kind === 'flare' || (e.result !== 'hit' && e.result !== 'blocked')) continue;
    b.lastCue = e.id;
    b.challenge = e.result === 'blocked' ? 1.45 : 2.5;
    b.next = 0;
    break;
  }
}

/** @returns {ArcadeBrain['response']} */
function chooseResponse(s, a, b, id) {
  if (a.faction !== 'police' || !s.tour) return;
  const target = id === playerId ? s.duel.player : s.duel.actors[id]?.duel;
  // Only the animation changes. Timing, recovery and collision still
  // belong to the same shared turn, including on a missed exchange.
  if (target?.guard > .3) return 'feint';
  if (id === playerId && b.challenge > 0) return 'jab';
  if (a.tension > 65 && a.unit !== 'fnsh') return 'mist';
  return 'press';
}

function avoidField(s, a, b) {
  for (const field of s.duel.zones) {
    if (field.cosmetic || field.kind === 'flare') continue;
    if (field.age < 0 || field.age >= field.life) continue;
    const dx = a.x - field.x, dz = a.z - field.z;
    const distance = Math.hypot(dx, dz);
    if (distance > field.radius + .35 || Math.abs((a.level || 0) - field.y) > .3 ||
        !clearPath(s, {x:a.x,y:.25,z:a.z}, {x:field.x,y:.25,z:field.z})) continue;
    reset(b, 'avoid');
    const radius = field.radius + .82;
    destination(b, field.x + (distance ? dx / distance : a.id % 2 ? 1 : -1) * radius,
      field.z + (distance ? dz / distance : 0) * radius);
    return true;
  }
  return false;
}

function notice(s, a, b, playerOpen) {
  const heading = -a.yaw;
  const sin = Math.sin(heading), cos = Math.cos(heading);
  let closest = sight * sight, person, id = null;
  let friend, aidDistance = 3.6 ** 2;
  function inspect(other) {
    const player = other === s.player;
    if (!player && (a === other || !available(s, other))) return;
    const ally = (player ? 'marcher' : other.faction) === a.faction;
    const dx = other.x - a.x, dz = other.z - a.z, d2 = dx * dx + dz * dz;
    if (d2 > (ally ? aidDistance : closest) || player && d2 > 3 ** 2) return;
    const stats = player ? s.duel.player : other.duel;
    const down = stats.fall || stats.stun || other.state === 'stumble' || other.state === 'recover' ||
      (player && (s.stagger || s.slip?.age >= 0 && s.slip.age < 1.1));
    if (ally ? !down && stats.morale > 28 : down || stats.health <= 0) return;
    if (d2 > 1 && dx * sin - dz * cos < .12 * Math.sqrt(d2)) return;
    if (!clearPath(s, a, other)) return;
    if (ally) {
      friend = other;
      aidDistance = d2;
    } else {
      person = other;
      id = player ? playerId : other.id;
      closest = d2;
    }
  }
  const view = s.session?.camera?.kind;
  if (playerOpen && !s.contact?.risk && !s.contact?.respite && view !== 'spectator' && view !== 'overview' &&
      !s.player.hidden && s.player.visible !== false) inspect(s.player);
  const crowd = s.session?.crowd;
  if (id !== playerId || !b.challenge) {
    if (crowd?.tick) nearbyActors(crowd, a, sight, inspect);
    else for (const actor of s.duel.actors) inspect(actor);
  }
  if (friend && (!person || closest > reach * reach)) {
    reset(b, 'support');
    look(a, b, friend);
    b.defending = true;
    if (aidDistance > 1.6 ** 2) destination(b, friend.x, friend.z);
    return;
  }
  if (person) {
    if (b.target !== id) {
      reset(b, 'warn');
      b.target = id;
      b.warned = .35 + random(b) * .3;
    }
    look(a, b, person);
    b.moving = false;
    b.defending = true;
    if (b.rest) {
      b.mode = 'recover';
      b.defending = false;
    } else if (closest > reach * reach) {
      b.mode = 'watch';
      if (s.session && closest < 3 ** 2 && !b.rest && !a.dispersing) {
        b.mode = 'approach';
        const gap = 1.16 / Math.sqrt(closest);
        destination(b, person.x + (a.x - person.x) * gap, person.z + (a.z - person.z) * gap);
      }
    } else if (!b.warned) {
      b.mode = 'ready';
      return id;
    } else {
      b.mode = 'warn';
    }
    return;
  }
  reset(b, 'observe');
  for (const cue of s.duel.effects) {
    if (cue.author === a.id || cue.age < 0 || cue.age > .42) continue;
    if ((cue.x - a.x) ** 2 + (cue.z - a.z) ** 2 > 5 ** 2) continue;
    b.mode = 'listen';
    look(a, b, cue);
    return;
  }
}

// Tick after movement. Stagger the more expensive perception checks, keep
// uninterrupted animations, and allow only one NPC a turn with the player.
export function thinkArcade(s, dt, start) {
  const game = s.duel;
  if (!(dt > 0) || !game?.engaged || s.civic || s.outcome || s.contact?.surrenderTime) return;
  let claimed = null, invited = null;
  let resting = game.partner >= 0;
  let active = 0;
  for (const a of game.actors) {
    const d = a.duel;
    if (!d || a.id === game.partner) continue;
    const b = d.brain ??= createBrain(a, s.session?.config?.seed ?? 2027 + s.stage);
    readChallenge(s,a,b,dt);
    if (b.challenge && !b.rest && !a.dispersing && !d.stun && !d.fall && !d.action &&
        available(s,a) && Math.hypot(s.player.x-a.x,s.player.z-a.z) <= 3 &&
        clearPath(s,a,s.player) && (!invited || b.lastCue > invited.duel.brain.lastCue)) invited = a;
    if (d?.action) active++;
    if (d?.brain?.playerRest > 0) resting = true;
    if (d?.brain?.target === playerId && !d.painted && available(s, a)) claimed = a;
  }
  if (invited && !resting && invited !== claimed) {
    if (claimed) reset(claimed.duel.brain,'observe');
    claimed = invited;
    invited.duel.brain.next = 0;
  }
  for (const a of game.actors) {
    const d = a.duel;
    if (!d || a.id === game.partner) continue;
    const b = d.brain;
    b.next -= dt;
    b.rest = Math.max(0, b.rest - dt);
    b.playerRest = Math.max(0, b.playerRest - dt);
    b.warned = Math.max(0, b.warned - dt);
    b.brace = Math.max(0, b.brace - dt);
    if (!available(s, a) || d.stun || d.fall || a.state === 'stumble' || a.state === 'recover') {
      reset(b, 'recover');
      d.guard = 0;
      continue;
    }
    if (d.painted) {
      reset(b,'regroup');
      b.challenge = 0;
      b.answered = -1;
      b.response = undefined;
      // The original movement goal takes over. There is no live or
      // remembered pursuit point during the remainder of the session.
      d.guard = a.unit === 'fnsh' && !a.dispersing && d.stamina > 20 && !d.panelRest
        ? Math.min(.55, d.guard + dt * 2) : 0;
      continue;
    }
    if (d.action) {
      b.mode = 'tag';
      b.moving = false;
      d.guard = 0;
      continue;
    }
    if (s.contact?.replyId === a.id) {
      // Only follow a still-visible reply partner. liveContact clears
      // this ID on any break in the observation or on expiry.
      reset(b,'approach');
      look(a,b,s.player);
      destination(b,s.player.x,s.player.z);
      d.guard = 0;
      continue;
    }
    d.facing = -a.yaw;
    if (b.next <= 0) {
      b.next = .19 + random(b) * .16;
      if (avoidField(s, a, b)) {
        b.next = .14;
      } else if (d.stamina < 22 || d.balance < 24 || d.morale < 22 || d.health < 18 || a.dispersing) {
        reset(b, 'regroup');
        // Rejoin a less crowded part of the group while recovering. Use
        // its moving destination, so a tired walker never gets left behind.
        if (s.session && a.goal && !a.dispersing) {
          destination(b, a.goal.x, a.goal.z + a.side * 2.1);
        }
      } else {
        const id = notice(s, a, b, !resting && (!claimed || claimed === a));
        if (b.target === playerId) claimed = a;
        // Save one turn for a player invitation in dense gatherings.
        const budget = s.session ? (claimed && id !== playerId ? 3 : 4) : 1;
        if (id !== undefined && active < budget && Math.cos(d.facing - b.heading) > .6) {
          b.response = chooseResponse(s,a,b,id);
          if (!start(a, id)) continue;
          b.answered = id === playerId && b.challenge > 0 ? d.action?.id ?? -1 : -1;
          active++;
          b.mode = 'tag';
          b.rest = 2 + random(b) * 1.3;
          if (id === playerId) b.playerRest = b.rest;
          b.defending = false;
        }
      }
    }
    // Short individual braces with time to rest between them.
    if (b.defending && !b.brace) b.brace = 1.13 + random(b) * .45;
    const defend = b.defending && b.brace > .51 && !d.action && d.stamina >= 10;
    d.guard = defend ? Math.min(1, d.guard + dt * 4) : 0;
  }
}
