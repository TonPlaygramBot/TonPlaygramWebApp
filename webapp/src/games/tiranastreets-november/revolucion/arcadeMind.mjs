// Short, local rounds of foam tag. A player invitation activates the game.
// All clocks and random streams belong to the attempt for replay and pause.
import { recognized } from './marchIdentity.mjs';
import { clearPath } from './arcadePhysics.mjs';
import { nearbyActors, openContact } from './crowdSim.mjs';
import { unavailableOfficer } from './evacuation.mjs';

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
    lastCue: -1, challenge: 0, answered: -1,
    pressure: 0, pressureHeading: 0, lastPressure: -1, stepAt:-10, nextSignal:0, followUntil:0,
    ward: a.faction === 'police' ? { active:false, phase:'idle', age:0, initial:0, rest:0, delay:0, hold:0, level:0 } : undefined
  };
  b.next = random(b) * .32;
  return b;
}

/** @typedef {ReturnType<typeof createBrain>} ArcadeBrain */

function available(s, actor) {
  // A departing marcher cannot start or receive a parallel colour duel
  // during the scripted pursuit. Player contact keeps its own rules.
  if (actor.faction==='marcher' && s.session?.pyramidOpening?.phase==='disperse') return false;
  return !actor.pole && !actor.extinguishing && !unavailableOfficer(actor) && !actor.retreating && !actor.fallingBack && !actor.relocating &&
    !actor.helper && !actor.injury && !actor.eyeSting && actor.visible !== false && !actor.hidden && !actor.held && !actor.paired &&
    actor.id !== s.duel.partner && actor.id !== s.contact?.ownerId && actor.state !== 'surrender' &&
    actor.duel && actor.duel.health > 0 && !actor.duel.reach && !(actor.duel.withdraw > 0);
}

function reset(b, mode) {
  b.mode = mode;
  b.looking = b.moving = b.defending = false;
  b.target = null;
  b.warned = 0;
}

function mind(s,a) {
  return a.duel.brain ??= createBrain(a, s.session?.config?.seed ?? 2027 + s.stage);
}

// Only a nearby, visible teammate can cue the shared animation. No
// participant positions, targets or pending actions travel with the cue.
// Briefly stagger two replies, even when several contacts share a tick.
export function signalLine(s, source) {
  const u = s.session;
  if (u?.mode !== 'free' || source?.faction !== 'police' || source.hidden || source.held ||
      u.director.event === 'calm' || u.director.event === 'disperse' || s.tour?.walking) return;
  const leader = mind(s,source);
  if (leader.nextSignal > s.elapsed) return;
  leader.nextSignal = s.elapsed + 2.15;
  let first, second, near = 3.4**2, far = near;
  nearbyActors(u.crowd,source,3.4,a => {
    if (a.faction !== 'police' || !available(s,a) || a.dispersing || a.stamina < 25 ||
        a.balance < 25 || a.state === 'stumble' || a.state === 'recover') return;
    const v = a.duel;
    const distance = (source.x-a.x)**2 + (source.z-a.z)**2;
    if (distance >= far || v.action || v.stun || v.fall || v.panelHit || v.rejoin ||
        v.painted || v.brain?.moving || v.brain?.ward?.active ||
        v.brain?.nextSignal > s.elapsed || !openContact(s,source,a)) return;
    if (distance < near) {
      second = first;
      far = near;
      first = a;
      near = distance;
    } else {
      second = a;
      far = distance;
    }
  });
  function cue(a,delay) {
    const b = mind(s,a);
    b.stepAt = s.elapsed + delay + .014*a.phase;
    b.nextSignal = s.elapsed + 2.15;
  }
  if (first) cue(first,.08);
  if (second) cue(second,.25);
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
  b.pressure = Math.max(0, b.pressure - dt);
  if (a.faction !== 'police' || !s.tour || s.tour.walking) return;
  if (a.extinguishing || unavailableOfficer(a) || a.duel.withdraw > 0 || a.duel.painted || a.paired || a.dispersing || a.held ||
      a.hidden || a.visible === false || s.contact?.ownerId === a.id) {
    b.pressure = b.challenge = 0;
    b.answered = -1;
    return;
  }
  const reserved = s.contact?.risk || s.contact?.respite;
  if (reserved) {
    b.challenge = 0;
    b.answered = -1;
  }
  const cues = s.duel.effects;
  let recent = false;
  for (let i = cues.length - 1; i >= 0; i--) {
    const e = cues[i];
    if (e.age > dt + 1e-6 || e.target !== a.id || e.kind === 'bloom' ||
        (e.result !== 'hit' && e.result !== 'blocked')) continue;
    // A group echo can cause an individual brace, never player pursuit.
    // Store a direction only. Losing sight cannot reveal the sender.
    if (!recent && s.session?.mode === 'free' &&
        (e.author === playerId || s.duel.actors[e.author]?.faction === 'marcher')) {
      recent = true;
      if (b.lastPressure !== e.id) {
        b.lastPressure = e.id;
        b.pressure = .86;
        b.pressureHeading = e.dx || e.dz ? Math.atan2(-e.dx,e.dz) : -a.yaw;
        b.next = 0;
      }
    }
    if (reserved || e.author !== playerId || e.id === b.lastCue || e.kind === 'flare') continue;
    b.lastCue = e.id;
    b.challenge = s.session?.mode === 'free' ? (e.result === 'blocked' ? 2.25 : 2.85)
      : (e.result === 'blocked' ? 1.45 : 2.5);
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
  if (a.tension > 65 && (a.unit !== 'fnsh' || s.session?.mode === 'free')) return 'mist';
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
  const officer = s.session?.mode === 'free' && a.faction === 'police';
  const urgent = officer && (b.challenge || b.pressure);
  const alert = officer && a.tension >= 60;
  const approachRange = urgent ? sight : alert ? 3.8 : 3;
  let priority=false, closest = sight * sight, person, id = null, waiting = false;
  let friend, aidDistance = 3.6 ** 2;
  function inspect(other) {
    const player = other === s.player;
    if (!player && (a === other || !available(s, other))) return;
    const ally = (player ? 'marcher' : other.faction) === a.faction;
    const dx = other.x - a.x, dz = other.z - a.z, d2 = dx * dx + dz * dz;
    const known=!ally && officer && recognized(s,other);
    if (!ally && priority && !known) return;
    if (d2 > (ally ? aidDistance : known && !priority ? sight*sight : closest) || player && d2 > (b.challenge || alert ? approachRange : 3) ** 2 ||
        Math.abs((a.level ?? 0) - (other.level ?? 0)) > .38) return;
    const stats = player ? s.duel.player : other.duel;
    const down = stats.fall || stats.stun || other.state === 'stumble' || other.state === 'recover' ||
      (player && (s.stagger || s.slip?.age >= 0 && s.slip.age < 1.1));
    // A brief stumble during an acknowledged exchange should not invite a
    // second responder. Keep only a visible warning until control returns.
    const pause = player && b.target === playerId && b.challenge > 0 && s.stagger > 0 &&
      !stats.stun && !stats.fall && !(s.slip?.age >= 0 && s.slip.age < 1.1);
    if (ally ? !down && stats.morale > 28 : (down && !pause) || stats.health <= 0) return;
    if (d2 > 1 && dx * sin - dz * cos < .12 * Math.sqrt(d2)) return;
    if (!openContact(s,a,other)) return;
    if (ally) {
      friend = other;
      aidDistance = d2;
    } else {
      priority=known;
      person = other;
      waiting = pause;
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
  if (friend && (!person || !urgent && closest > reach * reach)) {
    reset(b, 'support');
    look(a, b, friend);
    b.defending = true;
    if (aidDistance > 1.6 ** 2) destination(b, friend.x, friend.z);
    return;
  }
  if (person) {
    // Equipping a kit activates perception for everyone. It must not turn
    // every nearby marcher and officer into a pair chasing one another.
    // Watch from the moving group until a local wave or actual contact.
    if (id !== playerId && s.session?.mode === 'free' &&
        !priority && !(a.closing && person.closing) && closest > 1.1 ** 2) {
      reset(b,'watch');
      look(a,b,person);
      return;
    }
    if (b.target !== id) {
      reset(b, 'warn');
      b.target = id;
      b.warned = urgent ? .32 + random(b) * .17 : .35 + random(b) * .3;
    } else if (officer && b.mode === 'approach' && closest <= reach * reach) {
      // Keep one readable signal after closing a gap. Time spent walking
      // must not consume the entire warning while both hands are lowered.
      b.warned = Math.max(.32,b.warned);
    }
    look(a, b, person);
    b.moving = false;
    b.defending = true;
    if (waiting) {
      b.mode = 'warn';
      b.defending = false;
      b.next = .09;
    } else if (b.rest) {
      b.mode = 'recover';
      b.defending = false;
    } else if (closest > reach * reach) {
      b.mode = 'watch';
      if (s.session && closest < approachRange ** 2 && !b.rest && !a.dispersing) {
        b.mode = 'approach';
        const gap = 1.16 / Math.sqrt(closest);
        destination(b, person.x + (a.x - person.x) * gap, person.z + (a.z - person.z) * gap);
      }
    } else if (!b.warned) {
      b.mode = 'ready';
      return id;
    } else {
      b.mode = 'warn';
      if (officer) b.defending = false;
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

// Only the visible arcade cue is remembered. Its original author may
// already have left and is never passed to the pursuit/contact system.
function frontCue(s, a, point, range, vx, vz) {
  const dx = point.x - a.x, dz = point.z - a.z;
  const distance = dx*dx + dz*dz;
  if (distance > range*range || distance < 1e-6) return false;
  const facing = a.duel.facing;
  if (dx*Math.sin(facing) - dz*Math.cos(facing) < .32*Math.sqrt(distance)) return false;
  // Ignore receding cues and those visibly crossing somebody else's lane.
  const along = dx*vx + dz*vz;
  if (along >= 0 || (dx*vz - dz*vx)**2 > 1.09**2 * (vx*vx + vz*vz)) return false;
  return clearPath(s,{x:a.x,y:(a.level || 0) + 1.35,z:a.z},point);
}

function windingPalm(a) {
  return a.faction === 'marcher' && a.duel?.action?.kind === 'pad' && a.duel.action.phase === 'wind';
}

function wardCue(s,a,crowdPad) {
  const d = s.duel;
  const panel = a.unit === 'fnsh';
  for (const token of d.shots) {
    if (!panel && token.kind !== 'nova') continue;
    if (token.resting || token.action.resolved || token.age >= token.life ||
        token.kind === 'bloom' || token.y < (a.level || 0) || token.y > (a.level || 0) + 3.4) continue;
    const author = token.action.author;
    if (author !== playerId && d.actors[author]?.faction !== 'marcher') continue;
    if (frontCue(s,a,token,7.5,token.vx,token.vz)) return token;
  }
  if (!panel) return;
  // The palm tag has no flight. Its visible wind-up is the cue, and
  // recovery cannot retrigger a raise. Nearby co-players use the same test.
  function padCue(actor,pose) {
    if (pose?.action?.kind !== 'pad' || pose.action.phase !== 'wind' ||
        actor.visible === false || actor.hidden || actor.held || pose.fall || pose.stun ||
        Math.abs((a.level || 0) - (actor.level || 0)) > .3) return false;
    return frontCue(s,a,actor,1.95,Math.sin(pose.facing),-Math.cos(pose.facing));
  }
  if (padCue(s.player, d.player)) return s.player;
  let actor;
  if (crowdPad) nearbyActors(s.session.crowd,a,1.95,other => {
    if (!actor && other.faction === 'marcher' && padCue(other,other.duel)) actor = other;
  });
  return actor;
}

// One finite animation per officer. FNSH move the panel and its collider
// together. The other units lift just their arms for incoming festival
// lights. They cannot gain a panel collider from that pose.
export function stepWard(s,dt) {
  const game = s.duel;
  if (!(dt > 0) || s.session?.mode !== 'free' || !game?.engaged || s.outcome ||
      s.tour?.walking || s.contact?.surrenderTime) return;
  const crowdPad = s.session.crowd?.tick && game.actors.some(windingPalm);
  const hasCue = game.shots.length || crowdPad || game.player.action?.kind === 'pad';
  const lights = game.shots.some(token => token.kind === 'nova');
  for (const a of game.actors) {
    if (a.faction !== 'police') continue;
    const d = a.duel, b = d?.brain;
    if (!b?.ward) continue;
    const w = b.ward;
    const panel = a.unit === 'fnsh';
    if (!panel && !w.active && !w.rest && (!lights || d.guard)) continue;
    if (d.withdraw > 0 || a.extinguishing || unavailableOfficer(a)) {
      d.guard = a.shield = b.pressure = 0;
      w.active = false;
      w.level = 0;
      w.phase = 'recover';
      w.rest = .42;
      continue;
    }
    if (w.rest > 0) {
      w.rest = Math.max(0, w.rest - dt);
      if (!w.rest) w.phase = 'idle';
      continue;
    }
    if (!w.active && !hasCue && !b.pressure) continue;
    if (!available(s,a) || a.dispersing || a.cooldown || a.state === 'stumble' || a.state === 'recover' ||
        d.stun || d.fall || d.painted || d.action || d.panelRest || d.rest || b.rest ||
        s.contact?.replyId === a.id || d.stamina < 10 || d.balance < 20 || d.morale < 20) {
      if (w.active) {
        w.active = false;
        w.level = 0;
        w.phase = 'recover';
        w.rest = .42;
        if (b.mode === 'cover') reset(b,'recover');
        d.guard = a.shield = 0;
      }
      continue;
    }
    if (!w.active) {
      if (d.stamina < 22) continue;
      const cue = hasCue && wardCue(s,a,crowdPad);
      // A resolved contact can trigger a late defensive pose after a
      // reaction. It cannot revoke that contact or retrigger during rest.
      if (!cue && (!panel || !b.pressure || Math.cos(b.pressureHeading - d.facing) <= .32)) continue;
      reset(b,'cover');
      if (cue) look(a,b,cue);
      else {
        b.looking = true;
        b.heading = b.pressureHeading;
      }
      b.brace = 0;
      w.active = true;
      w.age = 0;
      w.initial = d.guard;
      w.delay = .035 + random(b)*.07;
      w.hold = (cue ? .26 : .15) + random(b)*.19;
      b.pressure = 0;
      d.stamina -= 4;
    }
    w.age += dt;
    const rise = (w.age - w.delay) / .19;
    const lower = (w.age - w.delay - .19 - w.hold) / .19;
    if (lower >= 1) {
      w.active = false;
      w.level = 0;
      w.rest = .42 + random(b)*.18;
      w.phase = 'recover';
      reset(b,'recover');
      b.next = 0;
      d.guard = a.shield = 0;
      continue;
    }
    w.phase = rise < 1 ? 'raise' : lower < 0 ? 'hold' : 'lower';
    const blend = Math.max(0, Math.min(1, lower < 0 ? rise : 1 - lower));
    const eased = blend * blend * (3 - 2 * blend);
    w.level = rise < 1 ? w.initial + (1 - w.initial)*eased : eased;
    if (panel) d.guard = a.shield = w.level;
  }
}

// Tick after movement. Stagger the more expensive perception checks, keep
// uninterrupted animations, and allow only one NPC a turn with the player.
export function thinkArcade(s, dt, start) {
  const game = s.duel;
  if (!(dt > 0) || !game?.engaged || s.civic || s.outcome || s.contact?.surrenderTime) return;
  let claimed = null, invited = null;
  let resting = game.partner >= 0 || s.contact?.approachId>=0;
  let active = 0;
  for (const a of game.actors) {
    const d = a.duel;
    if (!d || a.id === game.partner) continue;
    const b = mind(s,a);
    readChallenge(s,a,b,dt);
    if (!b.ward?.active && b.challenge && !b.rest && !a.dispersing && !d.stun && !d.fall && !d.action &&
        available(s,a) && Math.hypot(s.player.x-a.x,s.player.z-a.z) <= (s.session?.mode === 'free' ? sight : 3) &&
        openContact(s,a,s.player) && (!invited || b.lastCue > invited.duel.brain.lastCue)) invited = a;
    // Invited crowd poses already have a per-round cap. Do not let a
    // full chorus consume the one turn reserved for a player reply.
    if (d.action && !d.action.group && d.action.batonTarget==null) active++;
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
    if (d.withdraw > 0 || a.extinguishing || unavailableOfficer(a)) {
      reset(b, 'regroup');
      b.response = undefined;
      b.brace = b.playerRest = d.guard = d.reach = a.shield = 0;
      b.rest = Math.max(.45,b.rest);
      continue;
    }
    if (a.fallingBack) {
      reset(b,'regroup');
      b.response=undefined;
      b.pressure=b.challenge=b.playerRest=d.reach=0;
      const steady=a.unit==='fnsh' && Math.cos(a.yaw)<-.55 && !a.injury && !a.eyeSting &&
        !a.held && !a.paired && !a.slipping && a.state!=='stumble' && a.state!=='recover' &&
        !d.stun && !d.fall && !d.panelRest && !d.reaction && !d.action && d.stamina>20 && d.balance>24;
      d.guard=a.shield=steady ? Math.min(.55,d.guard+dt*2) : 0;
      continue;
    }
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
    if (b.ward?.active) continue;
    // Only one approach is shown at once. Helpers keep their own stop
    // positions and never acquire an individual tag or second warning.
    if (s.contact?.responders?.some(r=>r.id===a.id)) {
      reset(b,'approach');
      d.guard=0;
      b.next=0;
      continue;
    }
    if (b.next <= 0) {
      b.next = s.session?.mode === 'free' && (b.challenge || b.pressure)
        ? .10 + random(b) * .08 : .19 + random(b) * .16;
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
          // Keep the recovery and single-responder window. Tired
          // characters never receive the faster high-tension turn.
          const quick = s.session?.mode === 'free' && a.faction === 'police' &&
            a.tension >= 60 && d.stamina > 40;
          b.rest = (quick ? 1.65 : 2) + random(b) * (quick ? .85 : 1.3);
          if (id === playerId) b.playerRest = b.rest;
          b.defending = false;
        }
      }
    }
    // Short individual braces with time to rest between them.
    if (b.defending && !b.brace) b.brace = 1.13 + random(b) * .45;
    const defend = b.defending && !b.ward?.rest && b.brace > .51 && !d.action && d.stamina >= 10;
    d.guard = defend ? Math.min(1, d.guard + dt * 4) : 0;
  }
}
