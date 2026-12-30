import { sprayTiming } from './sprayTiming.mjs';
import { assemblyZ, chapterRows, startFormation, stepFormation, supportSlots, unitSizes } from './formation.mjs';
import { pepperExposure } from './playerResponse.mjs';
import { checkpointPush } from './clash.mjs';
import { blurFactor, hasBonus } from './gear.mjs';
import { keepInLane } from './streetLayout.mjs';
import { waterContact } from './waterCycle.mjs';
import { clearPath } from './arcadePhysics.mjs';
import { facesContact, nearbyActors, openContact } from './crowdSim.mjs';
import { recognized } from './marchIdentity.mjs';
import { cordonRange, observeContact, responseRange, stepResponse } from './officerResponse.mjs';
import { batonLimit, startBaton, stepBaton } from './batonSequence.mjs';
import { unavailableOfficer } from './evacuation.mjs';
import { breakFree, releasePlayer, respiteTime, stopSpray } from './contactRelease.mjs';
import { beginCustody } from './custody.mjs';

export const crowdSize = 16;
export const warningTime = .84;
export const arrestTime = 2.8;
export const marcherTime = 2.35;
export { respiteTime };
export const resistRepeat = .30;
const pressInterval = .13;
const fadeDelay = .38;
const idleGap = 6.4;
const retreat = 2.35;
const clamp01 = value => Math.min(1, Math.max(0, value));
const wave = timer => Math.sin(Math.PI * timer / .58);
const ease = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);

// All motion, including contact reactions, belongs to the attempt so a
// cloned or paused march can continue without a clock or a random source.
function actor(id, faction) {
  return {
    id, faction, x: 0, z: 0, vx: 0, vz: 0, yaw: faction === 'police' ? Math.PI : 0,
    stride: 0, lean: 0, tilt: 0, tension: 0, stamina: 1, morale: .8, resolve: 1,
    state: 'idle', stateTime: 0, recoil: 0, recovery: 0,
    duel: /** @type {import('./arcade.mjs').ArcadePose | undefined} */ (undefined)
  };
}

function transition(person, state, dt) {
  person.stateTime = person.state === state ? person.stateTime + dt : 0;
  person.state = state;
}

export function startContact(stage, firstStop) {
  const formation = startFormation(unitSizes[stage]);
  const state = {
    formation, line: firstStop.z - idleGap, pace: 0,
    officers: formation.members.map((_, i) => ({ ...actor(i, 'police'), advance: 0 })),
    support: supportSlots.map(({ unit }, i) => ({
      ...actor(formation.members.length + i, 'police'), unit, visible: false, advance: 0
    })),
    surrenderTime: 0, surrender: 0,
    risk: 0, distress: 0, officer: -1, warned: false, stung: false, nextWarning: 0,
    tug: 0, resistance: 0, pressAge: 0, pressed: false, holdAge: -1, waitForRelease: false,
    contested: false, braced: false, replyId: -1, replyTime: 0, replySerial: -1,
    baton: startBaton(), pepper: { ownerId:-1, age:0, range:0 },
    respite: 0, releasedId: -1, alert: false, pressedIn: false, alertRest: 0, approachId: -1, approachTime: 0,
    identifiedUntil:0, incidentAt: -10, observedAt: -10, observedSerial: -1, observedBy: -1,
    responders: /** @type {{id:number,lead:boolean,x:number,z:number,dx:number,dz:number,speed:number,delay:number}[]} */ ([]),
    marcherIndex: -1, marcherRisk: 0, marcherTug: 0, marcherEffort: 0,
    attending: -1, detained: 0, recovery: 0,
    intercept: /** @type {{id:number,target:number,x:number,z:number,speed:number}|null} */ (null),
    phase: 'idle', marcherPhase: 'idle', stepX:0, stepZ:0, ownerId: -1, attendingId: -1, marcherId: -1,
    cohesion: 0, tension: 0,
    followers: Array.from({ length: crowdSize }, (_, i) => ({
      ...actor(i + formation.members.length + supportSlots.length, 'marcher'),
      x: (i % 2 ? 1 : -1) * (2.25 + Math.floor(i / 2) % 3 * 1.6),
      z: 1.5 + Math.floor(i / 2) * .87, visible: i < 10 + stage, held: false, exit: 0,
      goalX: 0, goalZ: 0, previousX: 0, previousZ: 0, rally: .16,
      phase: (i * 2.4 + stage) % (Math.PI * 2), disperse: 0, startled: 0, slipping: false
    }))
  };
  positionOfficers(state);
  return state;
}

// Additional actors keep their own slots. An encounter can follow the same
// officer through a row change without changing the size of the FNSH cast.
export function callSupport(s) {
  const c = s.contact;
  const start = (s.index - 1) * 2;
  if (start < 0 || start >= c.support.length) return '';
  for (let i = start; i < start + 2; i++) {
    const officer = c.support[i];
    officer.visible = true;
    officer.x = (i % 2 ? 1 : -1) * 6;
    officer.z = c.line + (start ? 2.16 : 1.1);
    officer.stride = 1;
  }
  return supportSlots[start].name + (start ? ' joins FNSH' : ' join FNSH');
}

function advanceOfficer(state, officer, index, dt) {
  const risk = index === state.officer ? state.risk : index === state.attending ? state.marcherRisk : 0;
  const approach = unavailable(officer.duel) ? 0 : .4 * clamp01((risk - .19) * 6) + .26 * reach(risk);
  const change = Math.max(-dt, Math.min(dt, approach - officer.advance));
  officer.advance += change;
  return change;
}

function officerStep(state, person, x, z, dt) {
  const attending = person.id === state.officer || person.id === state.attending;
  const contact = attending && !state.surrenderTime;
  person.recovery = Math.max(0, person.recovery - dt);
  const brace = person.recovery > .3 ? Math.sin(Math.PI * (.86 - person.recovery) / .56) : 0;
  person.recoil = .18 * brace;
  person.z -= person.recoil;
  person.vx = (person.x - x) / dt;
  person.vz = (person.z - z) / dt;
  person.lean = brace * .17;
  person.tilt = (person.id % 2 ? 1 : -1) * brace * .066;
  person.tension = ease(person.tension, contact ? 1 : state.tension * .52, 3, dt);
  person.stamina = clamp01(person.stamina + dt * (contact ? -.14 : .12));
  person.morale = ease(person.morale, (1 - state.surrender) * (1 - person.tension * .28), 2, dt);
  person.resolve = person.morale * (.68 + .32 * person.stamina);
  transition(person, state.surrenderTime ? 'surrender' : person.recovery > .54 ? 'react' :
    person.recovery > 0 ? 'recover' : contact ? 'contact' :
    Math.hypot(person.vx, person.vz) > .12 ? 'walk' : 'idle', dt);
}

function positionOfficers(state, dt = 0) {
  // Bend the ends of the row to keep the group inside the march lane.
  for (let i = 0; i < state.officers.length; i++) {
    const member = state.formation.members[i];
    const flank = Math.max(0, Math.abs(member.x) - 5.35);
    const officer = state.officers[i];
    const x = officer.x, z = officer.z;
    if (dt > 0) {
      // The officer involved in the encounter takes a step out of the row,
      // then returns to the same spot when the warning clears.
      const change = advanceOfficer(state, officer, i, dt);
      officer.stride += (Math.abs(change) / dt - officer.stride) * (1 - Math.exp(-12 * dt));
    }
    officer.x = member.x - Math.sign(member.x) * flank * .73;
    officer.z = state.line + member.z - flank + officer.advance;
    officer.yaw = member.yaw;
    if (dt > 0) officerStep(state, officer, x, z, dt);
  }
  if (dt <= 0) return;
  for (const [i, officer] of state.support.entries()) {
    if (!officer.visible) continue;
    const x = officer.x, z = officer.z;
    const side = i % 2 ? 1 : -1;
    const outside = officer.unit === 'shqiponjat';
    const goal = side * supportSlots[i].offset;
    const dx = Math.max(-2.6 * dt, Math.min(2.6 * dt, goal - officer.x));
    const change = advanceOfficer(state, officer, state.officers.length + i, dt);
    officer.x += dx;
    // The inside pair enters a step further forward, then settles level.
    // Free the pavement in front of the first row as the shields come down.
    const clearance = clamp01(state.surrenderTime / .8);
    officer.z = state.line + 1.1 + officer.advance + clearance + (outside ? 0 : 1.06 * clamp01(Math.abs(officer.x) - 2.3));
    const stride = clearance > 0 && clearance < 1 ? .6 : Math.min(1, Math.hypot(dx * .5, change) / dt);
    officer.stride += (stride - officer.stride) * (1 - Math.exp(-12 * dt));
    officerStep(state, officer, x, z, dt);
  }
}

function moveLine(s, dt) {
  const c = s.contact, clash = s.clash;
  stepFormation(c.formation, chapterRows(s), dt);
  const surge = clash.active ? wave(clash.call) - wave(clash.counter) * .85 : 0;
  const gap = idleGap + retreat * checkpointPush(s) + surge;
  const desired = c.surrenderTime ? assemblyZ : Math.max(assemblyZ, s.chapter.stops[s.index].z - gap);
  // Catch up on long stretches between markers, then take shorter steps
  // as the line settles. There is no movement tied to Turi's own position.
  const delta = Math.max(-dt * (c.line - desired > 4 ? 7.6 : 5.3), Math.min(dt * 3.5, desired - c.line));
  c.line += delta;
  c.pace += (Math.min(1, Math.abs(delta) / (dt * 2.2)) - c.pace) * (1 - Math.exp(-12 * dt));
  positionOfficers(c, dt);
}

export function stepSurrender(s, dt) {
  if (dt <= 0) return;
  const c = s.contact;
  if (!c.surrenderTime) {
    clearReach(c);
    releasePlayer(c);
    c.respite = 0;
    c.releasedId = -1;
    c.waitForRelease = false;
    releaseMarcher(c);
  }
  c.surrenderTime = Math.min(3, c.surrenderTime + dt);
  moveLine(s, dt);
  const t = clamp01((c.surrenderTime - .32) / 1.12);
  c.surrender = t * t * (3 - 2 * t);
  for (const person of c.followers) {
    if (person.held) person.visible = false;
    person.stride = person.lean = person.tilt = person.vx = person.vz = 0;
    person.yaw = ease(Math.atan2(Math.sin(person.yaw), Math.cos(person.yaw)), 0, 6, dt);
    if (person.visible) transition(person, 'chant', dt);
  }
  if (c.surrenderTime >= 3 - 1e-9) {
    c.surrenderTime = 3;
    s.outcome = 'win';
    s.events.push('win');
  }
}

function officerAt(c, index) {
  return index < c.officers.length ? c.officers[index] : c.support[index - c.officers.length];
}

function clearReach(c) {
  for (const actors of [c.officers, c.support]) {
    for (const person of actors) if (person.duel) person.duel.reach = 0;
  }
}

function reach(risk) {
  const t = clamp01((risk - warningTime / arrestTime) / .34);
  return t * t * (3 - 2 * t);
}

function phase(officer, risk) {
  const extension = reach(risk);
  if (officer.duel) officer.duel.reach = extension;
  return risk < warningTime / arrestTime ? 'warn' : extension < 1 ? 'reach' : 'hold';
}

// A successful effort buys a brief recovery window. In Story the actors
// still collide while this runs. A live encounter needs a fresh push.
function recovering(s, dt) {
  const c = s.contact;
  if (!s.resistHeld) c.waitForRelease = false;
  if (c.respite <= 0) return false;
  c.respite = Math.max(0,c.respite - dt / respiteTime);
  if (c.respite < 1e-9) {
    c.respite = 0;
    c.releasedId = -1;
  }
  return true;
}

// Tap edges and the accessible hold share one cadence. They cannot stack
// or rewind the deadline. A continuous hold wins only one encounter.
function resist(s, officer, dt) {
  const c = s.contact;
  const pressed = !!s.resistTapped;
  const tap = pressed && !c.pressed;
  c.pressed = pressed;
  const holding = !!s.resistHeld && !c.waitForRelease;
  const start = holding && c.holdAge < 0;
  c.holdAge = !holding ? -1 : start || tap ? 0 : c.holdAge + dt;
  const repeat = c.holdAge >= resistRepeat - 1e-9;
  if (repeat) c.holdAge = Math.max(0,c.holdAge - resistRepeat);
  if (c.resistance > 0) {
    c.pressAge += dt;
    const fading = Math.max(0,Math.min(dt,c.pressAge - fadeDelay));
    c.resistance = clamp01(c.resistance - .18 * fading);
  }
  if (c.ownerId < 0 || !(tap || start || repeat) || (c.resistance && c.pressAge < pressInterval)) return false;
  c.pressAge = 0;
  const effort = c.contested ? .215 : .27;
  c.resistance = clamp01(c.resistance + effort + (c.braced ? .08 : 0));
  if (c.resistance < 1) return false;
  breakFree(s,officer);
  return true;
}

function releaseMarcher(c) {
  c.attending = c.attendingId = c.marcherIndex = c.marcherId = -1;
  c.stepX = c.stepZ = 0;
  c.marcherPhase = 'idle';
  c.marcherRisk = c.marcherTug = c.marcherEffort = 0;
}

function unavailable(pose) {
  return pose?.stun > 0 || pose?.fall > 0 || pose?.dash > 0 || pose?.health <= 0 || pose?.withdraw > 0;
}

function unobstructed(s, officer, person) {
  return !s.duel || clearPath(s,
    { x:officer.x, y:(officer.level ?? 0)+1, z:officer.z },
    { x:person.x, y:(person.level ?? 0)+1, z:person.z });
}

// Resolve body overlap before choosing a single owner. A closer neighbour
// cannot take over another officer's clock, even during a row transition.
function nearby(s, person, owner, reserved) {
  const { officers, support } = s.contact;
  if (person.hidden || unavailable(person === s.player ? s.duel?.player : person.duel)) return -1;
  for (let i = 0; i < officers.length + support.length; i++) {
    const officer = officerAt(s.contact, i);
    if (officer.hidden || officer.visible === false || unavailable(officer.duel)) continue;
    const dx = person.x - officer.x, dz = person.z - officer.z;
    if (Math.abs(dx) < .73 && dz > -.4 && dz < 1.08) {
      if (!unobstructed(s, officer, person)) continue;
      // A moving support actor can enter a marcher's space from the side.
      // Resolve along the shallower axis instead of snapping them forward.
      if (person.faction === 'marcher' && .73 - Math.abs(dx) < 1.08 - dz) {
        person.x = officer.x + (dx < 0 ? -.73 : .73);
      } else {
        person.z = officer.z + 1.08;
      }
      if (officer.recovery <= 0 && person.vz < -.21) officer.recovery = .86;
    }
  }
  let best = 2.12 ** 2, index = -1;
  for (let i = 0; i < officers.length + support.length; i++) {
    if (i === reserved || (owner !== -1 && i !== owner)) continue;
    const officer = officerAt(s.contact, i);
    if (officer.hidden || officer.visible === false || unavailable(officer.duel)) continue;
    const d = (person.x - officer.x) ** 2 + (person.z - officer.z) ** 2;
    if (d >= best) continue;
    if (!unobstructed(s, officer, person)) continue;
    index = i;
    best = d;
  }
  return index;
}

function warn(s) {
  if (s.elapsed < s.contact.nextWarning) return;
  s.contact.nextWarning = s.elapsed + .85;
  s.events.push('lineWarning');
}

function fadeDistress(s,dt) {
  const c = s.contact;
  c.distress = Math.max(0, c.distress - dt / (1.55 * (hasBonus(s.equipped, 'goggles') ? blurFactor : 1)));
}

function playerContact(s, dt) {
  const c = s.contact, p = s.player;
  fadeDistress(s,dt);
  const before = p.z;
  const owner = nearby(s, p, c.officer, c.attending);
  if (before < p.z) p.vz = Math.max(0, p.vz);
  if (recovering(s, dt)) return;
  if (owner < 0) return releasePlayer(c);
  const officer = officerAt(c, owner);
  if (c.ownerId !== -1 && c.ownerId !== officer.id) return releasePlayer(c);
  advanceContact(s, officer, owner, dt);
}

// The end of an actual two-way exchange can start a contested attempt.
// Reserve only the author of a confirmed reply, then wait out the pose.
// The short reservation never carries across a wall, dodge or separation.
function replyOwner(s, dt) {
  const c = s.contact, u = s.session;
  const agents = u.crowd.agents;
  if (c.replyTime <= 0) {
    for (const cue of s.duel.effects) {
      if (cue.age > dt + 1e-6 || cue.result !== 'hit' || cue.target !== -1 ||
          cue.author < 0 || cue.kind !== 'pad' || cue.id <= c.replySerial) continue;
      if (agents[cue.author]?.duel?.brain?.answered !== cue.id) continue;
      c.replySerial = cue.id;
      c.replyId = cue.author;
      c.replyTime = 1.4;
      break;
    }
  }
  if (c.replyId < 0) return -1;
  const a = agents[c.replyId];
  c.replyTime -= dt;
  if (!a || a.id !== c.replyId || !validPair(s,a,s.player,2.35) || c.replyTime <= 0 ||
      u.camera.kind === 'spectator' || u.camera.kind === 'overview' ||
      u.dash || s.duel.player.dash || s.duel.player.fall || s.duel.player.health <= 0) {
    c.replyId = -1;
    c.replyTime = 0;
    return -1;
  }
  if (a.duel.action || s.duel.player.stun || Math.hypot(a.x-s.player.x,a.z-s.player.z) > 1.5) return -1;
  return a.id;
}

function validPair(s, a, p, radius = 1.5) {
  return a.faction === 'police' && !a.extinguishing && !unavailableOfficer(a) && !a.fallingBack && !a.relocating && !p.relocating &&
    !a.held && !a.injury && !a.eyeSting && !a.dispersing && !a.duel.painted && !a.hidden &&
    a.visible !== false && a.state !== 'stumble' && a.state !== 'recover' && !unavailable(a.duel) &&
    (s.session.mode !== 'free' || a.stamina > 8 && a.balance > 8 && !a.duel.rejoin) &&
    !p.held && !p.helper && !p.injury && !p.eyeSting && (p.x-a.x)**2 + (p.z-a.z)**2 <= radius**2 && openContact(s,a,p);
}

function clearPair(s) {
  const c = s.contact, agents = s.session.crowd.agents;
  const a = agents[c.attendingId], p = agents[c.marcherId];
  if (a) {
    a.paired = false;
    a.duel.reach = 0;
  }
  if (p) p.paired = false;
  releaseMarcher(c);
}

export function resetLiveContact(s) {
  const c = s.contact;
  clearPair(s);
  const officer = s.session.crowd.agents[c.ownerId];
  if (officer) officer.duel.reach = 0;
  c.replyId = -1;
  c.replyTime = 0;
  releasePlayer(c);
  c.alertRest = c.approachTime = 0;
  c.approachId = -1;
  c.identifiedUntil=0;
  if (s.session.config?.career) for (const a of s.session.crowd.agents) a.identifiedUntil=0;
  c.incidentAt = c.observedAt = -10;
  c.observedSerial = c.observedBy = -1;
  c.responders.length = 0;
  c.intercept=null;
}

// The crowd owns the 0–100 stamina values until finishArcade copies them
// into each pose. Walking crew mirror this scale. Story has its own scale.
function expend(person, cost) {
  person.duel.stamina = Math.max(0, (person.stamina ?? person.duel.stamina) - cost);
  if (person.stamina != null) person.stamina = person.duel.stamina;
}

// A visible contest has three beats after the warning. The animation
// samples the current beat while effort persists between them. A tired
// participant can lose their grip before a detention is complete.
function contestMarcher(s, a, p, before) {
  const c = s.contact;
  const warning = warningTime / arrestTime;
  const progress = clamp01((c.marcherRisk - warning) / (1 - warning));
  if (!progress) return false;
  const gain = (c.marcherRisk - Math.max(before,warning)) / (1 - warning);
  const effort = (.6*p.stamina + .25*p.balance + .15*p.morale) / 100;
  const grip = (.7*a.stamina + .3*a.balance) / 100;
  c.marcherTug = Math.sin(progress * 3 * Math.PI) ** 2;
  // Close a small gap with equal and opposite motion, keeping normal
  // collision and street constraints in charge of the next movement.
  const dx = p.x-a.x, dz = p.z-a.z;
  const gap = Math.hypot(dx,dz);
  const pace = c.marcherPhase === 'hold' ? (.23 + .57*c.marcherTug)/Math.max(.6,gap) : 0;
  c.stepX = -dx*pace;
  c.stepZ = -dz*pace;
  const stretch = Math.max(0,gap - .93);
  const pull = stretch * gain * (9 + 5*c.marcherTug);
  a.vx += dx*pull;
  a.vz += dz*pull;
  p.vx -= dx*pull;
  p.vz -= dz*pull;
  c.marcherEffort = clamp01(c.marcherEffort + gain * (.64 + .57*effort - .45*grip));
  expend(a, gain * (5 + 6*effort));
  expend(p, gain * (4 + 6*grip));
  if (c.marcherEffort < 1 && a.stamina > 8) return false;
  p.starBreak = Math.max(p.starBreak, .86);
  if (a.duel.brain) a.duel.brain.rest = Math.max(a.duel.brain.rest,.9);
  c.recovery = 1.6;
  if (Math.hypot(p.x-s.player.x,p.z-s.player.z) < 8 && !c.risk) {
    s.notice = 'Marcher broke free · Regroup';
    s.noticeTime = 1.3;
    s.events.push('clashBeat');
  }
  clearPair(s);
  return true;
}

function tenseScene(u) {
  return (u.director.event === 'clash' || u.tension >= 70) &&
    u.director.event !== 'calm' && u.director.event !== 'disperse';
}

// Reserve at most one officer for a marcher in the two-metre proximity
// cell. A player encounter takes priority. This only moves the responder;
// the existing continuous-contact test still owns the capture timer.
function approachMarcher(s,available) {
  const u=s.session,c=s.contact,agents=u.crowd.agents;
  if (c.ownerId>=0 || c.approachId>=0 || c.responders.length || u.crowd.line?.recallPatrols) return;
  let best=4,chosen,person;
  for (const a of agents) {
    if (a.unit!=='fnsh' || !(a.nearMarcher>=0) || a.inTransit || a.rush || a.stamina<22 ||
        a.duel.brain?.ward?.active || a.duel.brain?.target===-1 || !available(a)) continue;
    if ((a.x-s.player.x)**2+(a.z-s.player.z)**2<=cordonRange**2) continue;
    const p=agents[a.nearMarcher];
    if (p?.faction!=='marcher' || !available(p) || p.aiding || p.receiving || p.relocating) continue;
    const d=(p.x-a.x)**2+(p.z-a.z)**2;
    if (d>=best || !validPair(s,a,p,2)) continue;
    best=d;
    chosen=a;
    person=p;
  }
  if (!chosen) return;
  const gap=Math.max(.78,Math.sqrt(best)),t=.78/gap;
  c.intercept={id:chosen.id,target:person.id,speed:4.8,
    x:person.x+t*(chosen.x-person.x),z:person.z+t*(chosen.z-person.z)};
}

// One nearby pair can enter a separate encounter on the same clock as
// Turi. Bind both IDs and validate the contact again after every move.
// The break and relief periods keep a crowded scene from locking
// the same two characters together indefinitely.
function crowdAttempt(s, dt) {
  const c = s.contact, u = s.session, {agents} = u.crowd;
  c.recovery = Math.max(0,c.recovery - dt);
  const tense = tenseScene(u);
  const free = u.mode === 'free';
  const active = free || (s.duel.engaged && tense);
  const career=free && u.config?.career;
  c.intercept=null;
  if (c.recovery || !active || career && u.crowd.line?.recallPatrols || !career && u.director.event === 'calm' ||
      u.director.event === 'disperse' || u.camera.kind === 'spectator') {
    if (c.attendingId >= 0) clearPair(s);
    return;
  }
  const available = a => a && !a.starBreak && !a.helper && !a.injury && !a.eyeSting && !a.held && !a.dispersing && !a.hidden && a.visible !== false &&
    a.state !== 'stumble' && a.state !== 'recover' && !unavailable(a.duel) && !a.duel.action;
  let a = agents[c.attendingId], p = agents[c.marcherId];
  if (c.attendingId < 0) {
    if (career) approachMarcher(s,available);
    // A sustained contact can cross its threshold and part again between
    // two AI updates. Sample the live contact on the same simulation tick.
    if (!u.crowd.metrics.contacts || (!free && u.crowd.tick % 6)) return;
    let best = 1.15 ** 2;
    const consider = (officer, other) => {
      if (other?.faction !== 'marcher' || !other.touching || !available(other)) return;
      const d = (officer.x-other.x)**2+(officer.z-other.z)**2;
      const priority=d-(recognized(s,other)?1.15**2:0);
      if (d>=1.15**2 || priority>=best || !validPair(s,officer,other)) return;
      a = officer;
      p = other;
      best = priority;
    };
    for (const officer of agents) {
      if (officer.faction !== 'police' || officer.id === c.ownerId || officer.id === c.approachId || officer.id === c.releasedId ||
          officer.id === c.replyId || officer.id === u.crowd.metrics.pushedId || officer.duel.painted || !officer.touching ||
          officer.duel.brain?.target === -1 || c.responders.some(r=>r.id===officer.id) || !available(officer)) continue;
      // Continuous contact is measured for one pair. Passing a neighbour
      // cannot contribute time to somebody else's warning.
      const intercept=c.intercept?.id===officer.id && c.intercept.target===officer.nearMarcher;
      const sustained = free && (officer.contactTime >= .36 || intercept);
      const local = s.duel.engaged && (officer.duel.brain?.pressure || u.tension >= 48 && officer.tension >= 55);
      if (!tense && !local && !sustained) continue;
      if (!s.duel.engaged && !sustained && officer.unit !== 'fnsh') continue;
      if (free) {
        if (officer.playerPress || officer.stamina < 22 || officer.duel.brain?.ward?.active || officer.duel.rejoin > 0) continue;
        // Two neighbours can both be touching different people. Only the
        // actual partner recorded by crowd movement owns this contact.
        const partner=intercept ? officer.nearId : officer.contactId;
        const other = agents[partner];
        if (other?.id === partner) consider(officer,other);
      } else nearbyActors(u.crowd,officer,1.15, other => consider(officer,other));
    }
    if (!p) return;
    c.intercept=null;
    c.attending = c.attendingId = a.id;
    c.marcherIndex = c.marcherId = p.id;
    a.paired = p.paired = true;
  }
  if (!available(a) || !available(p) || a.id !== c.attendingId || p.id !== c.marcherId ||
      p.faction !== 'marcher' || a.id === c.ownerId || a.id === c.replyId || !validPair(s,a,p)) {
    clearPair(s);
    c.recovery = .75;
    return;
  }
  a.yaw = Math.atan2(a.x-p.x,a.z-p.z);
  a.duel.facing = -a.yaw;
  if (free) {
    p.yaw = Math.atan2(p.x-a.x,p.z-a.z);
    p.duel.facing = -p.yaw;
    a.shield = a.duel.guard = p.duel.guard = 0;
  }
  const before = c.marcherRisk;
  c.marcherRisk = clamp01(c.marcherRisk + dt / marcherTime);
  c.marcherPhase = phase(a,c.marcherRisk);
  if (free && contestMarcher(s,a,p,before)) return;
  if (c.marcherRisk < 1 - 1e-9) return;
  c.detained++;
  p.held = true;
  p.heldTime = 4.6;
  p.dispersing = true;
  p.stamina = Math.max(0,p.stamina - 10);
  s.resolve = Math.max(0,s.resolve - 4);
  s.notice = 'Marcher detained · Regroup';
  s.noticeTime = 1.8;
  s.events.push('marcherHeld');
  c.recovery = 5;
  clearPair(s);
  if (free) beginCustody(s,a,p);
}

// All three groups share one visible approach on a tense street. Before
// that point, an elevated local mood only shortens the continuous push
// needed to invite a warning. In Career the host already moved the player,
// so crossing the FNSH line must work even with zero local velocity.
function alertOwner(s,dt,previous) {
  const u = s.session, c = s.contact, p = s.player;
  const tense = tenseScene(u);
  const career = u.config.career && !u.crowd.line?.recallPatrols;
  if (u.mode !== 'free' || c.alertRest || c.replyId >= 0 || u.field?.player.rescue ||
      (!career && !tense && c.observedBy<0 && !u.crowd.metrics.pressure) ||
      !career && (u.director.event === 'calm' || u.director.event === 'disperse') ||
      u.camera.kind === 'spectator' || u.camera.kind === 'overview' || u.dash ||
      unavailable(s.duel.player) || s.slip.age >= 0 && s.slip.age < 1.1) return -1;
  if (!career && s.duel.engaged && u.crowd.agents.some(a => a.duel.brain?.playerRest > 0)) return -1;
  // A visible approach is separate from contact. No reach, progress or
  // distress until the original close-range test passes on a later tick.
  const following = career && u.crowd.agents[previous]?.unit==='fnsh';
  const approachRange = c.observedBy>=0 || following ? responseRange : career ? cordonRange : 3;
  const warningRange = 1.45;
  let best = warningRange ** 2, id = -1, candidate = -1, nearest = approachRange ** 2;
  nearbyActors(u.crowd,p,career || tense || c.observedBy>=0 ? approachRange : warningRange,a => {
    if (a.faction !== 'police' || a.id===c.attendingId || career && a.inTransit || a.fallingBack || a.extinguishing || unavailableOfficer(a) ||
        !(career && a.unit==='fnsh') && c.responders.some(r=>!r.lead && r.id===a.id)) return;
    const v = a.duel, b = v.brain;
    const witnessed = c.observedBy===a.id;
    const d = (p.x-a.x)**2 + (p.z-a.z)**2;
    const close = career && a.unit==='fnsh' && d<=(a.id===previous ? responseRange : cordonRange)**2 && !a.slipping && !a.distress;
    const pressedIn = close || a.playerPress >= (u.tension >= 60 && a.tension >= 60 ? .28 : .42);
    if ((!close && !tense && !witnessed && a.playerPress<.14) || a.paired || a.stamina < 22 || v.rejoin > 0 ||
        v.action || v.reach || b?.rest || !close && !witnessed && b?.challenge || b?.ward?.active ||
        b?.target != null && b.target !== -1) return;
    // Reserve the original walker if still eligible. A closer neighbour
    // entering actual warning range has priority over a distant approach.
    const priority = a.id === previous ? -1 : d;
    if (d >= (close ? 1.24 : warningRange) ** 2 || !pressedIn && !tense && !witnessed) {
      if (id >= 0 || priority > nearest ||
          !close && !facesContact(-a.yaw,a,p) || !validPair(s,a,p,approachRange)) return;
      candidate = a.id;
      nearest = priority;
      return;
    }
    if (!u.crowd.metrics.pressure || priority >= best ||
        !close && !facesContact(-a.yaw,a,p) || !validPair(s,a,p)) return;
    best = priority;
    id = a.id;
    c.pressedIn = pressedIn;
  });
  if (id < 0 && candidate >= 0) {
    c.approachTime = candidate === previous ? c.approachTime + dt : dt;
    if (c.approachTime < 1.8) c.approachId = candidate;
    else c.alertRest = respiteTime;
  }
  return id;
}

// All sources name one owner and use the same warning, reach and hold.
// Losing the owner discards the entire attempt, including its clock.
export function liveContact(s, dt) {
  if (!s.tour || s.tour.walking || s.outcome || !(dt > 0)) return;
  observeContact(s,dt);
  attempt(s,dt);
  stepResponse(s,dt);
}

function attempt(s,dt) {
  const c = s.contact, u = s.session;
  c.alertRest = Math.max(0,c.alertRest-dt);
  const previous = c.approachId;
  crowdAttempt(s, dt);
  c.approachId = -1;
  if (recovering(s, dt)) {
    c.approachTime = 0;
    return;
  }
  if (u.config.career && u.crowd.line?.recallPatrols) {
    c.approachTime=0;
    return releasePlayer(c);
  }
  const pushed = u.crowd.metrics.pushedId;
  const reply = c.ownerId < 0 && pushed < 0 ? replyOwner(s,dt) : -1;
  let id = c.ownerId >= 0 ? c.ownerId : pushed >= 0 ? pushed : reply;
  if (id < 0) {
    id = alertOwner(s,dt,previous);
    c.alert = id >= 0;
  }
  const a = u.crowd.agents[id];
  if (c.approachId < 0) c.approachTime = 0;
  // A mist cue can land between attempts. Give the HUD time to show it
  // even when the contact clock is idle, without inventing an owner.
  if (!a && c.ownerId < 0 && !c.risk && c.distress) return fadeDistress(s,dt);
  if (!a) return releasePlayer(c);
  c.replyId = -1;
  c.replyTime = 0;
  if (c.attendingId === id) clearPair(s);
  a.duel.reach = 0;
  const quiet=(u.director.event === 'calm' || u.director.event === 'disperse') &&
    !(u.config.career && a.unit==='fnsh' && !u.crowd.line?.recallPatrols);
  const interrupted = a.id !== id || u.camera.kind === 'spectator' || a.duel.action ||
    c.baton.age >= 0 && (c.baton.ownerId !== id || u.camera.kind === 'overview' ||
      quiet ||
      a.duel.reaction || a.duel.panelHit || a.slipping || a.distress || s.slip.age >= 0 && s.slip.age < 1.1) ||
    c.alert && (u.camera.kind === 'overview' || quiet ||
      !c.pressedIn && c.observedBy!==id && !tenseScene(u) || a.paired || a.held) ||
    unavailable(s.duel.player) || u.dash || !validPair(s,a,s.player);
  if (interrupted) return releasePlayer(c);
  if (reply === id || c.observedBy === id || c.contested && pushed === id && u.push ||
      u.config.career && a.unit==='fnsh') c.baton.assault = true;
  if (reply === id || c.ownerId === id && pushed === id && u.push) c.contested = true;
  c.braced = !!(u.guard && s.stamina > 5 && !s.stagger && !s.duel.player.action &&
    facesContact(u.camera.yaw,s.player,a));
  facePlayer(s, a, dt);
}

// On a city walk the street corridors and parked car replace the square
// bounds. The crew supplies a single visible candidate on the same clock.
export function walkingContact(s, a, dt) {
  if (!s.tour?.walking || s.outcome || !(dt > 0) || recovering(s, dt)) return;
  const c = s.contact;
  if (!a?.visible || a.hidden || a.relocating || a.extinguishing || unavailableOfficer(a) || a.fallingBack ||
      a.duel.painted || a.finished || (c.ownerId >= 0 && c.ownerId !== a.id) ||
      s.session.camera.kind === 'spectator' || unavailable(a.duel) || unavailable(s.duel.player) ||
      Math.abs((a.y ?? 0)-(s.tour.y ?? 0)) >= .38 ||
      Math.hypot(s.player.x - a.x, s.player.z - a.z) > 1.5) return releasePlayer(c);
  facePlayer(s, a, dt);
}

function facePlayer(s, a, dt) {
  const c = s.contact;
  fadeDistress(s,dt);
  a.yaw = c.baton.age >= 0 ? c.baton.yaw : Math.atan2(a.x - s.player.x,a.z - s.player.z);
  a.duel.facing = -a.yaw;
  if (s.session.mode === 'free') {
    a.duel.guard = 0;
    if (a.shield != null) a.shield = 0;
    expend(a, dt * (2 + c.resistance * 6 + (c.braced ? 2 : 0)));
    if (a.duel.stamina <= 8) {
      a.duel.reach = 0;
      if (s.tour.walking) a.finished = true;
      return releasePlayer(c);
    }
  }
  advanceContact(s, a, a.id, dt);
}

function advanceContact(s, officer, owner, dt) {
  const c = s.contact;
  // A sustained forward press has already established continuous contact.
  // Keep the full warning and ordinary resist effort, then use the same
  // tempo as a repeated push. Only the time beyond the warning speeds up.
  const elapsed = dt * (c.braced ? .62 : 1);
  const warningLeft = Math.max(0, warningTime - c.risk * arrestTime);
  const contested = c.contested ? elapsed : c.pressedIn ? Math.max(0, elapsed - warningLeft) : 0;
  const advance = elapsed + .24 * contested;
  // Warnings can start while the actor is still walking. Require actual
  // contact before counting the first reach frame, even across a long tick.
  if (c.alert && c.risk * arrestTime + advance >= warningTime &&
      Math.hypot(officer.x-s.player.x,officer.z-s.player.z) > 1.24) return releasePlayer(c);
  if (c.baton.count < batonLimit && resist(s, officer, dt)) return;
  c.officer = owner;
  c.ownerId = officer.id;
  const next = clamp01(c.risk + advance / arrestTime);
  const warning = warningTime / arrestTime;
  // Passive play still gets the ordinary arrest. A stale button, walking
  // through the city or a last tap in the hold cannot extend the deadline.
  const effort = c.resistance > .32 && c.pressAge <= fadeDelay;
  const baton = s.session?.mode === 'free' && !s.tour?.walking &&
    (c.baton.age >= 0 || c.phase !== 'hold' && (c.baton.assault || effort));
  // The same hand cannot raise the can and a baton together. Only the
  // validated officer owns this clock, including during a street patrol.
  const jet = c.pepper;
  if (baton || c.braced) stopSpray(c);
  else if (!c.stung && next * arrestTime >= warningTime - sprayTiming.raise) {
    jet.ownerId = officer.id;
    jet.age = next * arrestTime - warningTime;
  } else if (jet.ownerId === officer.id) jet.age += dt;
  if (jet.age >= sprayTiming.emit + sprayTiming.lower) stopSpray(c);
  if (jet.ownerId === officer.id) jet.range = Math.hypot(officer.x-s.player.x,officer.z-s.player.z);

  if (baton && next >= warning) {
    const result = stepBaton(s,officer,dt);
    if (result === 'miss' || result === 'block') return breakFree(s,officer);
    c.stung = true;
    if (result === 'swing') {
      // This arm is busy. No simultaneous grab, pull or time-based loss.
      c.phase = 'reach';
      c.risk = Math.max(c.risk,warning + (1-warning)*c.baton.count/(batonLimit+1));
      c.tug = officer.duel.reach = 0;
      return;
    }
    c.risk = 1;
  } else c.risk = next;
  c.phase = phase(officer, c.risk);
  if (s.session?.mode==='free') {
    // Only the validated pair shares a motion beat. Integrate velocity
    // through normal movement next tick, never teleport through scenery.
    const beat=clamp01((c.risk*arrestTime-warningTime)/(arrestTime-warningTime));
    c.tug=beat>0 && beat<1 ? Math.sin(3*Math.PI*beat)**2 : 0;
    if (c.tug && !s.tour?.walking) {
      const p=s.player, dx=officer.x-p.x,dz=officer.z-p.z;
      const d=Math.hypot(dx,dz);
      const tension=(c.contested ? 1 : .65)*(c.braced ? .28 : 1)*(1-.78*c.resistance);
      const impulse=c.tug*tension*clamp01((d-.76)/.35)*Math.min(.06,dt)*10/(d||1);
      p.vx+=dx*impulse;
      p.vz+=dz*impulse;
      officer.vx-=dx*impulse*.4;
      officer.vz-=dz*impulse*.4;
    }
  }
  if (!c.warned && c.risk >= .04) {
    c.warned = true;
    warn(s);
  }
  if (!c.stung && c.risk >= warningTime / arrestTime) {
    c.stung = true;
    if (c.braced) {
      s.events.push('clashBeat');
    } else {
      pepperExposure(s);
      c.distress = 1;
      s.stagger = Math.max(s.stagger, c.contested ? .42 : .32);
      s.events.push('disoriented');
    }
  }
  if (c.risk >= 1 - 1e-9) {
    c.risk = 1;
    if (s.session) clearPair(s);
    else releaseMarcher(c);
    s.outcome = 'arrested';
    beginCustody(s,officer,s.player);
    s.events.push('lose');
  }
}

// Separate feet before measuring contact or risk. Even in the last chapter
// the fixed cast has at most 120 pairs, so no auxiliary grid is needed.
function separate(a, b, share) {
  const dx = a.x - b.x, dz = a.z - b.z;
  const square = dx * dx + dz * dz;
  if (share < 1 && square < 2.1 ** 2) {
    if (a.recovery > 1) b.startled = .42;
    if (b.recovery > 1) a.startled = .42;
  }
  if (square >= .82 ** 2) return;
  const gap = Math.sqrt(square);
  const x = gap > 0 ? dx / gap : 1;
  const z = gap > 0 ? dz / gap : 0;
  const overlap = .82 - gap;
  a.x += x * overlap * share;
  a.z += z * overlap * share;
  if (share === 1) return;
  b.x -= x * overlap * (1 - share);
  b.z -= z * overlap * (1 - share);
}

function stumble(person) {
  if (person.recovery > 0) return;
  person.recovery = 1.26;
  person.recoil = 3.2;
  person.tension = 1;
  person.stamina *= .79;
}

function senseHazards(person, hazards, effects) {
  let slip = false;
  for (const h of hazards) {
    if (h.age < 0) continue;
    const size = effects?.[h.type];
    if (!size) continue;
    if (h.type === 'water') {
      if (waterContact(person, h, size) === 'slip') slip = true;
    } else if (((person.x - h.x) / size.width) ** 2 + ((person.z - h.z) / size.depth) ** 2 <= 1) {
      person.disperse = .85;
    }
  }
  if (slip && !person.slipping) stumble(person);
  person.slipping = slip;
}

function moveMarchers(s, dt, effects) {
  const c = s.contact, p = s.player, clash = s.clash;
  const stop = s.chapter.stops[s.index];
  const surge = clash.active ? 1.35 + clash.ground * 1.7 + wave(clash.call) - wave(clash.counter) -
    (clash.broken ? 1.8 : 0) : 0;
  const leading = clamp01((5.4 - (p.z - c.line)) / 1.6);
  for (let i = 0; i < c.followers.length; i++) {
    const person = c.followers[i];
    if (person.held) {
      person.exit = Math.max(0, person.exit - dt);
      person.visible = person.exit > 0;
      continue;
    }
    const row = Math.floor(i / 2), side = i % 2 ? 1 : -1;
    person.previousX = person.x;
    person.previousZ = person.z;
    person.visible = i < 10 + s.joined + s.stage;
    person.recovery = Math.max(0, person.recovery - dt);
    person.disperse = Math.max(0, person.disperse - dt);
    person.startled = Math.max(0, person.startled - dt);
    if (person.visible) senseHazards(person, s.hazards, effects);
    // The leading pair accompanies Turi. Others have destinations on the
    // route itself. Their preferred side, pace and idle rhythm are stable.
    const wander = Math.sin(s.elapsed * (.57 + .08 * row) + person.phase);
    if (row === 0) {
      person.goalX = p.x + side * ((clash.active ? 1.25 : 2.25) + .18 * wander);
      person.goalZ = p.z + 1.5 - Math.max(surge, 2.92 * leading);
    } else {
      const restless = person.disperse > 0 || clash.broken > 0;
      // Wait for space as the old checkpoint clears. This keeps early
      // arrivals from being swept into the departing group during a win.
      const gathering = row === 1 ? Math.max(stop.z, c.line + 4) : Math.max(stop.z, p.z - 4.2);
      person.goalX = stop.x * .26 + side * (1.36 + row % 3 * 1.78 + wander * .74);
      person.goalZ = gathering + row * 1.53 + Math.cos(s.elapsed * .75 + person.phase) - surge;
      if (restless) {
        person.goalX += side * 2.15;
        person.goalZ += 2.8;
      } else if (row === 1 && clash.active && (s.chanting || clash.call) && !person.recovery) {
        // The first volunteers surge, touch the row and fall back on
        // contact. Their return trip leaves a gap for others to fill.
        person.goalZ = c.line + .93;
      }
    }
    const dx = person.goalX - person.x, dz = person.goalZ - person.z;
    const gap = Math.max(.01, Math.hypot(dx, dz));
    // Keep the two escorts in view when the chapter starts far from them.
    const speed = row ? 4.5 + .15 * (i % 4) + person.stamina * 1.7 : Math.max(8, gap * 4 - 20);
    const blend = 1 - Math.exp(-(row ? 2.7 : 4.5) * dt);
    const balance = 1 - .82 * clamp01((person.recovery - .48) / .5);
    const amount = Math.min(blend, speed * dt / gap) * balance;
    person.x += dx * amount;
    person.z += dz * amount + person.recoil * dt;
    person.recoil *= Math.exp(-6 * dt);
    keepInLane(person, s.stage, s.trucks);
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < c.followers.length; i++) {
      const a = c.followers[i];
      if (!a.visible || a.held) continue;
      for (let j = i + 1; j < c.followers.length; j++) {
        const b = c.followers[j];
        if (b.visible && !b.held) separate(a, b, .5);
      }
      separate(a, p, 1);
      if (s.companion) separate(a, s.companion, 1);
      keepInLane(a, s.stage, s.trucks);
    }
  }
}

function reactMarcher(person, s, contact, dt) {
  const { clash } = s;
  person.vx = (person.x - person.previousX) / dt;
  person.vz = (person.z - person.previousZ) / dt;
  const speed = Math.hypot(person.vx, person.vz);
  const heading = person.recovery ? person.yaw : speed > .85 ? Math.atan2(-person.vx, -person.vz) : 0;
  const turn = heading - person.yaw;
  person.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-7 * dt));
  person.stride = ease(person.stride, clamp01(speed / 4.2), 9, dt);
  const retreating = clash.broken || person.disperse;
  const chanting = s.chanting || clash.call || s.cheer.age >= 0;
  person.tension = ease(person.tension, contact ? 1 : retreating ? .85 :
    person.startled ? .71 : clash.active ? .47 : .08, 2, dt);
  person.stamina = clamp01(person.stamina + dt * (contact ? -.14 : speed > 4.4 ? -.048 : .15));
  person.morale = ease(person.morale, chanting ? 1 : .8 - .49 * person.tension, 1.6, dt);
  person.resolve = person.morale * (.65 + .35 * person.stamina);
  const pose = Math.sin(Math.PI * person.recovery / 1.26);
  person.lean = pose * .36 + person.startled * .24;
  person.tilt = Math.sin(person.phase) * pose * .2;
  person.rally = ease(person.rally, person.recovery ? 0 : chanting ? 1 : contact ? .72 : .11, 6, dt);
  transition(person, person.recovery > .7 ? 'stumble' : person.recovery > 0 ? 'recover' :
    contact ? 'contact' : retreating ? 'disperse' : person.startled ? 'react' : chanting ? 'chant' :
    speed > 1 ? 'walk' : speed > .27 ? 'gather' : 'idle', dt);
}

function crowdContact(s, dt, effects) {
  const c = s.contact;
  c.recovery = Math.max(0, c.recovery - dt);
  moveMarchers(s, dt, effects);
  let candidate = -1, attending = -1, voices = 0, tension = 0, active = 0;
  for (let i = 0; i < c.followers.length; i++) {
    const person = c.followers[i];
    if (!person.visible || person.held) continue;
    const before = person.z, lateral = person.x;
    const officer = nearby(s, person, i === c.marcherIndex ? c.attending : -1,
      c.respite ? c.releasedId : c.officer);
    if ((person.z > before || person.x !== lateral) && person.vz < -.21) stumble(person);
    keepInLane(person, s.stage, s.trucks);
    reactMarcher(person, s, officer >= 0, dt);
    active++;
    tension += person.tension;
    if (!person.recovery && !person.disperse && !person.startled) {
      const dx = s.player.x - person.x, dz = s.player.z - person.z;
      voices += person.resolve * clamp01(1 - (dx * dx + dz * dz) / 100);
    }
    if (officer < 0 || c.recovery || (c.marcherIndex >= 0 && i !== c.marcherIndex)) continue;
    if (candidate === -1) {
      candidate = i;
      attending = officer;
    }
  }
  c.cohesion = voices / Math.max(10 + s.stage, active);
  c.tension = tension / Math.max(1, active);
  if (candidate < 0) return releaseMarcher(c);
  const person = c.followers[candidate];
  const officer = officerAt(c, attending);
  if (c.marcherIndex !== -1 && (c.attendingId !== officer.id || c.marcherId !== person.id)) return releaseMarcher(c);
  c.attending = attending;
  c.attendingId = officer.id;
  c.marcherIndex = candidate;
  c.marcherId = person.id;
  const old = c.marcherRisk;
  c.marcherRisk = clamp01(old + dt / marcherTime);
  c.marcherPhase = phase(officer, c.marcherRisk);
  if (!c.warned && old < .06 && c.marcherRisk >= .06) warn(s);
  if (c.marcherRisk < 1 - 1e-9) return;
  person.held = true;
  person.vx = person.vz = person.stride = 0;
  transition(person, 'detained', dt);
  person.exit = 1.15;
  c.detained++;
  if (officer.duel) officer.duel.reach = 0;
  releaseMarcher(c);
  c.recovery = 5;
  const loss = Math.min(6, s.resolve);
  s.resolve -= loss;
  s.notice = 'Marcher arrested  ·  Resolve −' + loss;
  s.noticeTime = 2.25;
  s.events.push('marcherHeld');
}

export function stepContact(s, dt, effects) {
  if (s.civic || s.session || s.outcome || s.contact.surrenderTime || dt <= 0) return;
  clearReach(s.contact);
  moveLine(s, dt);
  playerContact(s, dt);
  if (!s.outcome) crowdContact(s, dt, effects);
}
