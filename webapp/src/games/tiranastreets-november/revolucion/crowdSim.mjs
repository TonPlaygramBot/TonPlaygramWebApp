import {marchColour,openPalette} from './marchIdentity.mjs';
// The player and all agents use the march's local street coordinates. The caller
// advances this plain data on the campaign clock, including during camera changes.
import { officerMotion, stepOfficerMotion, returnStride } from './officerMotion.mjs';
import { marcherGait, stepMarcherGait } from './marcherGait.mjs';
import { regroupState, stepRegroup } from './regroup.mjs';
import { passingState, readPassing, yieldingToPlayer } from './pedestrianFlow.mjs';
import { conditionStride, noteCollision, tickCondition } from './recovery.mjs';
import { officerRun } from './officerResponse.mjs';
import { stepOfficerFire } from './officerFire.mjs';
import { runClock, stepRun } from './fnshRun.mjs';
import { rescueState, rescueVelocity, stepRescue, unavailableOfficer } from './evacuation.mjs';
import { equipmentState } from './equipmentDrops.mjs';
import { keepBySupportKarts } from './supportKart.mjs';
import { stepGathering, stepLine, supportLine } from './supportLine.mjs';
import { marchRhythm, rhythmGoal, stepRhythm } from './crowdRhythm.mjs';
import { keepInLane, shieldReadiness } from './streetLayout.mjs';
import { avoidWave, noPatient, volunteerState } from './fieldTeams.mjs';
import { keepByVan } from './newsroom.mjs';
import { stepCustody } from './custody.mjs';
import { createTrucks, waterContact } from './waterCycle.mjs';
import { waterImpact } from './waveCue.mjs';
import { clearPath } from './arcadePhysics.mjs';
import { readLightCues, lightTarget, limitStep } from './crowdLights.mjs';
import { assignPosts, attendantX, attendantZ, bayWeight, crowdCount, crowdLayout, gatheringUnit, officerCount, openingFocus } from './crowdLayout.mjs';
import { toptaniIndex } from './toptani.mjs';
import { hasRails, slideRails } from './railCollision.mjs';
import { lineWeight } from './responseBeat.mjs';
import { chooseVisitors, visitBay } from './bayWalk.mjs';
export { crowdCount, officerCount };

/** @typedef {'idle'|'walk'|'gather'|'chant'|'react'|'contact'|'stumble'|'recover'|'disperse'} CrowdState */
/** @typedef {'fnsh'|'shqiponjat'|'operacionalja'|'civilian'} CrowdUnit */
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const scale = value => clamp(value, 0, 100);
const body = .78;
const stumble = .52, recover = .86;

// One empty border cell on every edge avoids special cases in the neighbour
// loop. The cell side is at least the longest local interaction radius.
const cell = 2;
const columns = Math.ceil(17.4 / cell) + 2;
const rows = Math.ceil(73 / cell) + 2;
const cellIndex = a => 1 + Math.floor((a.x + 8.7) / cell) + (1 + Math.floor((a.z + 70) / cell)) * columns;

// Reuse the last contact grid for perception. Call after movement, when
// all actor positions already belong to the current simulation tick.
export function nearbyActors(crowd, observer, radius, visit) {
  if (!crowd.tick) return;
  const center = cellIndex(observer);
  const span = Math.ceil(radius / cell);
  const row = Math.floor(center / columns), col = center % columns;
  const right = Math.min(columns - 1, col + span), end = Math.min(rows - 1, row + span);
  for (let r = Math.max(0, row - span); r <= end; r++) {
    for (let c = Math.max(0, col - span); c <= right; c++) {
      for (let i = crowd.heads[r * columns + c]; i >= 0; i = crowd.next[i]) {
        if (i !== observer.id) visit(crowd.agents[i]);
      }
    }
  }
}

export function createCrowd(count = 60, seed = 27, tension = 45, district = 0, free = false, career = false, pyramidStart = false) {
  const opening = pyramidStart && free && career && district===1;
  const seats = opening ? 8 : career && free ? 4 : 0;
  const size = crowdCount(count) + seats;
  const rank = opening ? Math.round((size-seats)*.30) : officerCount(size-seats, district);
  const officers = rank + seats;
  const layout = crowdLayout(district);
  const junction = free && district===toptaniIndex;
  const focus = openingFocus(district,free);
  // Career keeps a clear strip for the cabs ahead of the shield line.
  // The Toptani opening must also clear both banks of police rails.
  const rankGap = career ? (junction ? 9.8 : 5.45) : 0;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const agents = Array.from({ length: size }, (_, id) => {
    const police = id < officers;
    const index = police ? id : id - officers;
    const side = police ? -1 : 1;
    const mounted = police && id>=rank;
    const total = police ? rank : size - officers;
    const width = Math.min(police ? layout.width : 14, Math.ceil(Math.sqrt(total * (police ? layout.aspect : 1.65))));
    const row = Math.floor(index / width);
    const lane = index % width - (Math.min(width, total - row * width) - 1) / 2;
    const offset = lane * (police ? layout.step : 1.06) + (random() - .5) * (police ? layout.jitter : .18);
    // Keep smaller marches spread along the route as well. The civilian
    // group starts in loose clusters rather than repeating the officer rows.
    const spacing = police ? layout.spacing : clamp(6.72 / (Math.ceil(total / width) - 1), 1, 2.25);
    const depth = row * spacing + (random() - .5) * (police ? .19 : Math.min(.6, spacing - .8));
    const x = offset;
    // Keep the first row clear of the rails and the last clear of the cab.
    const z = focus + side * ((police ? rankGap || (junction ? 1.95 : 1.75) : 1.75) + depth);
    const unit = mounted ? 'fnsh' : police && opening ? (id%9<5 ? 'fnsh' : 'shqiponjat') : police ? gatheringUnit(layout,index,free) : 'civilian';
    return {
      id, faction: /** @type {'marcher'|'police'} */ (police ? 'police' : 'marcher'),
      lightStep: /** @type {import('./crowdLights.mjs').LightStep | undefined} */ (undefined),
      duel: /** @type {import('./arcade.mjs').ArcadePose | undefined} */ (undefined),
      unit: /** @type {CrowdUnit} */ (unit), side, offset, depth, swayWidth: police ? layout.sway : .87,
      motion:free && police ? officerMotion(id,x,z) : undefined,
      gait:police ? undefined : marcherGait(id,x,z), travelling:false, mounted, inTransit:false, hidden:mounted, visible:!mounted,
      plainClothes:career && !police && marchColour(id)===openPalette, identifiedUntil:0,
      postX:offset, postDepth:depth, stance:0, rankGap:police ? rankGap : 0,
      x, z, vx: 0, vz: 0, yaw: police ? Math.PI : 0,
      goal: { x, z }, phase: random() * Math.PI * 2, pace: 1.45 + random() * 1.15,
      stamina: 75 + random() * 25, morale: 60 + random() * 30,
      tension: scale(tension + (random() - .5) * 18), resolve: 70 + random() * 30,
      state: /** @type {CrowdState} */ ('idle'), stateTime: 0,
      ...volunteerState(), ...regroupState(), ...rescueState(), passing:passingState(),
      pyramidHood:false, pyramidRunning:false,
      pyramidMove: /** @type {{x:number,z:number,speed:number}|undefined} */ (undefined),
      frontRow: /** @type {number | undefined} */ (undefined), part: '', pole:0,
      scattered:false, returning:false, scatter:0, pauseStep:0, returnDelay:0,
      shield: 0, wet: 0, distress: 0, balance: 100, touching: false,
      danger: 10, neighbours: 0, cooldown: 0, impact: 0, slipping: false,
      surge: 0, regroup: 0, challenge: false, nearX: x, nearZ: z, closing: false,
      nearId: -1, contactId: -1, contactTime: 0, playerPress: 0, playerTouch: false,
      baySide: 0, bayIndex: -1, responding:false, fallingBack:false, lineLane:-1, lineGoal:{x,z},
      joining:false, joinAt:0, rush:/** @type {import('./fnshRun.mjs').RunStep | undefined} */ (undefined),
      chanting: false, answerAt: -1, answerTurn: 0, dispersing: false, starBreak: 0, cell: 0, startled: false,
      custodyPose:/** @type {import('./custody.mjs').CustodyPose|null} */(null),
      extinguishing:/** @type {import('./officerFire.mjs').FireResponse|null} */(null),
      held: false, heldTime: 0, paired: false, fleetSlot: -1, attendingBay:false
    };
  });
  if (free) assignPosts(agents,rank,layout);
  chooseVisitors(seats ? agents.filter(a=>!a.mounted) : agents,free ? createTrucks(0,district,true,career) : undefined);
  return {
    rankGap, run:free ? runClock() : null,
    agents, kit:equipmentState(), evacuated:0, takenIn:0, transfers:[],
    line:free ? supportLine(district) : null, rhythm:marchRhythm(), barrier:{observer:-1, age:0}, tick: 0, event: '', heads: new Int16Array(columns * rows), next: new Int16Array(size),
    metrics: { contacts: 0, nearby: 0, stumbles: 0, tension: scale(tension), meanMorale: 75,
      collision: 0, pressure: 0, pressureX: 0, pressureZ: 0, unbraced: false, touching: false, pushed: false, pushedId: -1, pairs: 0, decisions: 0 }
  };
}

/** @typedef {ReturnType<typeof createCrowd>['agents'][number]} CrowdAgent */

function change(a, state) {
  if (a.state !== state) {
    a.state = state;
    a.stateTime = 0;
  }
}

function availableForRow(a) {
  const v = a.duel;
  return a.unit === 'fnsh' && !unavailableOfficer(a) && !a.fallingBack && !a.hidden && a.visible !== false && !a.paired && !a.held &&
    !a.relocating && !a.dispersing && !a.injury && !a.eyeSting && !a.distress && !a.slipping &&
    a.balance > 22 && a.stamina > 22 && a.state !== 'stumble' && a.state !== 'recover' &&
    !v?.stun && !v?.fall && !v?.action && !v?.withdraw && !v?.rejoin && !v?.painted && !v?.panelRest;
}

// One observer cues a weight shift in nearby members. Read the last complete
// positions before moving anybody. Neighbours see the character giving the
// cue, never a hidden player position or a copied arrest target.
function stepBarrier(crowd, frame, dt) {
  const {agents,barrier} = crowd, s = frame.blockers, p = frame.player;
  const view = s?.session?.camera?.kind;
  let observer, best = 4.2 ** 2;
  if (s?.session?.mode === 'free' && !s.tour?.walking && !s.contact?.respite &&
      view !== 'spectator' && view !== 'overview' && frame.event !== 'calm' && frame.event !== 'disperse') {
    for (const a of agents) {
      if (a.side > 0) break;
      const d = (a.x-p.x)**2 + (a.z-p.z)**2;
      // A half-step along the line shouldn't hand the cue back and forth
      // between two equally close officers.
      const score = d - (a.id===barrier.observer ? .65 : 0);
      if (d > 4.2**2 || score > best || !availableForRow(a) || s.contact?.responders?.some(r=>r.id===a.id) ||
          !facesContact(-a.yaw,a,p) || !openContact(s,a,p)) continue;
      observer = a;
      best = score;
    }
  }
  barrier.observer = observer?.id ?? -1;
  barrier.age = observer ? Math.min(1,barrier.age+dt) : 0;
  for (const a of agents) {
    if (a.side > 0) break;
    if (!availableForRow(a) || a.id === s?.contact?.ownerId || a.id === s?.contact?.approachId ||
        s?.contact?.responders?.some(r=>r.id===a.id)) {
      a.stance = 0;
      continue;
    }
    let active = false;
    if (observer) {
      const d = (a.x-observer.x)**2 + (a.z-observer.z)**2;
      active = a === observer || (d < 4.4**2 && barrier.age > .055 + .059*Math.sqrt(d) + .011*a.phase && openContact(s,observer,a));
    }
    a.stance = clamp(a.stance + dt*(active ? 3.4 : -2.5),0,1);
  }
}

// The director can still say "gather" during a local exchange. Slowing
// the front row twice (at the slot and on the final step) breaks a live
// approach. Keep the relaxed gait behind them and when calm returns.
const frontRow = a => a.depth < 1.1;
function canSettle(a, frame) {
  const duel = frame.blockers?.duel;
  if (!frontRow(a) || frame.event === 'calm' || !duel?.engaged) return true;
  // Engaged persists for the whole district. Only follow an active cue
  // and allow a single encounter to finish before resuming idle sway.
  const until = duel.chorus?.until;
  return !duel.player?.action && (!until || frame.time > until + 3);
}

// Each character has an independent destination on the street, a walking pace,
// and a different phase of the chant. The two groups meet at the event focus.
function decide(a, frame, distance2, dt, free) {
  const { event, time, action, focus } = frame;
  const police = a.side < 0;
  const called = distance2 < 4.8 ** 2 && action && !police;
  const sway = Math.sin(time * .7 + a.phase);
  const retreating = a.lightStep && a.lightStep.end > time;
  const onDuty=a.unit==='fnsh' && frame.blockers?.session?.config?.career && !a.fallingBack;
  a.dispersing = a.retreating || a.relocating || retreating || !!a.duel?.withdraw || a.held || a.starBreak > 0 ||
    (a.scattered ? a.scatter>.1 : event === 'disperse' && !onDuty) || a.resolve < 24 || a.stamina < (a.dispersing ? 36 : 12);
  // Pressure travels across neighbouring slots. Only a small part of the
  // front of each crowd steps forward at once. The rest leave a gap, even
  // after the first arcade turn and while the shared destination moves.
  const chorus = frame.blockers?.duel?.chorus;
  const engaged = frame.blockers?.duel?.engaged;
  const grouped = free && police && !a.dispersing && event !== 'calm';
  if (!grouped && a.duel?.brain) a.duel.brain.stepAt = -10;
  const reply = grouped ? lineWeight(a,time) : 0;
  // A local contest can outlast the group cue. Finish the approach for
  // one short beat, then leave the slot free. Never renew from proximity.
  if (free && chorus?.until > time && chorus.contacts >= 2 && a.closing &&
      a.danger < 2.1 && a.challenge && a.duel?.brain) a.duel.brain.followUntil = chorus.until + .85;
  const follow = free && a.duel?.brain?.followUntil > time && a.challenge;
  // A random individual offset alone does not turn a quiet opening into
  // a surge. Keep the high-tension gathering and explicit event cues.
  const tense = a.tension > 72 && (!free || engaged || frame.tension > 72);
  const close = !a.scattered && !a.helper && !a.injury && !a.eyeSting && !a.dispersing && event !== 'calm' && (event === 'clash' || tense ||
    follow || free && chorus?.until > time && chorus.contacts >= 2);
  a.closing = close && (!free || frontRow(a) && a.balance > 25 && a.stamina > 25 &&
    !a.duel?.rejoin && !a.regroup && (reply > .5 || Math.cos(1.45*a.offset + .58*time) > .13));
  const grouping = event === 'gather' || event === 'arrival';
  const settled = free && canSettle(a,frame) && !a.dispersing && !a.closing && !a.scattered &&
    (event==='gather' || event==='chant' || event==='calm');
  const spread = a.dispersing ? 1.21 : settled && !police ? 1.04 : grouping ? .89 : 1;
  const spacing = a.rankGap || (event === 'march' ? (free ? 1.74 : 1.04) : (free ? 2.04 : 1.72));
  // A moving crowd has a wider front than a stationary chant. The gap
  // reopens progressively behind the few actors with a contact animation.
  // Once a gathering is active the extra space persists between calls.
  // In a quiet gathering, keep the field crews' original arrival paths.
  const active = engaged || event==='march' || event==='chant' || event==='clash' || event==='arrival';
  const margin = free && !police && !a.closing && !a.dispersing && active && event!=='calm'
    ? (event==='march' ? 1.32 : .97) + .26*sway : 0;
  // The group briefly takes a firmer step without chasing a moving actor.
  // Retain the quiet gap, independent slot width and normal body solver.
  const gap = a.dispersing ? 4.4 + 1.7 * sway : a.closing ? -.24 : event === 'calm' ? Math.max(3.35,spacing) : spacing - reply*.81;
  // While travelling, sway within half a slot. Adjacent marchers keep
  // their own cadence without swapping paths every few steps.
  const marching = margin && event==='march' && !a.scattered;
  // At a stop, one small weight transfer followed by a pause. The old
  // circular destination could cross both neighbours' walking lanes.
  const swayWidth = a.swayWidth*(1-.64*reply)*(settled ? .28 : marching ? .5 : 1);
  const shift = settled ? clamp(2.4*Math.sin(time*(.54+.026*a.phase)+a.phase),-1,1) : sway;
  const joining = event === 'arrival' && a.id % 4 === 1;
  // Stagger the deeper rows so faces and the paths between ranks remain
  // visible from street level. Keep the underlying marching slot intact.
  const stagger = settled && !police ? .38*a.swayWidth*Math.cos(a.depth*1.4) : 0;
  const lane = a.offset * (joining ? .43 : spread) + stagger;
  a.goal.x = clamp(focus.x + lane + swayWidth * shift, -8.3, 8.3);
  const drift = settled ? shift * Math.cos(a.phase) : Math.cos(time * .92 + a.phase);
  a.goal.z = clamp(focus.z - (frame.ground || 0) * (police ? 1 : .68) + a.side * (a.depth * (joining ? .4 : 1) + gap + margin + swayWidth * drift), -69.7, 2.8);
  // Front-row offsets are signed. A negative one must not cancel the
  // minimum space for a walking bystander on an inward sway.
  if (margin && event==='march') {
    const edge = focus.z - (frame.ground || 0)*.68 + 2.05;
    a.goal.z = Math.max(a.goal.z,Math.min(2.8,edge));
  }
  if (free && police && (!a.duel?.brain || a.stance) && !a.dispersing && !a.paired && !a.injury && !a.eyeSting) {
    if (a.unit === 'fnsh') {
      const weight = .64+.36*a.stance;
      const x = focus.x+a.postX+.075*sway;
      const z = focus.z-(frame.ground||0)-a.postDepth-(a.closing ? -.24 : spacing-.23*a.stance-.81*reply);
      a.goal.x = clamp(a.goal.x+(x-a.goal.x)*weight,-8.3,8.3);
      if (event !== 'calm') a.goal.z = clamp(a.goal.z+(z-a.goal.z)*weight,-69.7,2.8);
    } else if (!a.closing) {
      a.goal.z = Math.max(-69.7,a.goal.z-(a.postDepth-a.depth));
    }
  }
  // The Toptani cabs stay in their bays even when the focus drifts.
  if (a.rankGap && frame.trucks[0]?.fixedPost && !a.closing && !a.dispersing) {
    a.goal.z = Math.min(-52.8,a.goal.z);
  }
  let attended;
  if (free && a.fleetSlot>=0 && !a.stance && !a.paired && !a.injury && !a.dispersing &&
      !a.eyeSting && !a.relocating && !a.duel?.action && !a.duel?.reach) {
    const truck=frame.trucks[a.fleetSlot];
    const weight=truck && !truck.offStreet && truck.visible!==false ? bayWeight(focus,truck) : 0;
    if (weight && (truck.state==='parked' || truck.state==='flow')) {
      // Parked vehicles are part of the gathering. Keep a nearby actor
      // within its lane. Departures, service and returns get a clear bay.
      attended=truck;
      a.goal.x += (attendantX(truck)+.12*sway-a.goal.x)*weight;
      a.goal.z += (clamp(attendantZ(truck)+.12*sway,-69.7,2.8)-a.goal.z)*weight;
      a.closing = false;
    }
  }
  a.attendingBay=!!attended;
  // The leading side fills the space vacated by the retreating rank.
  // Keep lateral posts and all normal path and contact constraints.
  const advance=frame.blockers?.session?.crowd.line?.advance;
  if (advance===a.side && !a.dispersing && !a.helper && !a.held && !a.paired && !a.injury &&
      !a.eyeSting && !a.relocating && !a.fallingBack && !a.joining && !a.attendingBay) {
    if (police && a.unit==='fnsh') a.goal.z=clamp(focus.z+3.5-a.postDepth,-69.7,2.8);
    if (!police) a.goal.z=clamp(focus.z-4.5+a.depth,-69.7,2.8);
  }
  // Steer away from the vehicle envelope before contact. A returning
  // tanker gives walkers time to clear its parking space during the last
  // part of the refill, without reactivating the collider prematurely.
  for (const truck of frame.trucks) {
    if (truck===attended || truck.fixedPost || truck.offStreet || truck.state === 'refill' && truck.water < .77) continue;
    if (Math.abs(a.z - truck.z) >= 6 || a.goal.x * truck.x <= 0) continue;
    // Sandbox has no truck formation to follow. A step already inside
    // the clear aisle must not pull an encounter sideways as a cab passes.
    if (frame.blockers?.session?.mode==='sandbox' &&
        Math.max(Math.abs(a.x),Math.abs(a.goal.x))<=Math.abs(truck.x)-2.4) continue;
    const edge = clamp((Math.abs(a.z - truck.z) - 4) / 2, 0, 1);
    a.goal.x *= .69 + .31 * edge;
  }
  // A real call reaches the nearest available marchers first. Capture a
  // single glance on its leading edge, without tracking a moving player.
  const listening = free && called && !frame.push && !frame.guard && !a.helper &&
    !a.dispersing && !a.scattered && !a.paired && !a.injury && !a.eyeSting && !a.receiving &&
    a.supportFor<0 && !a.duel?.action && !a.duel?.fall && !a.duel?.stun &&
    a.state!=='stumble' && a.state!=='recover' && openContact(frame.blockers,a,frame.player);
  if (!listening) a.answerAt = -1;
  else if (a.answerAt<0) {
    a.answerAt = time + .12 + .083*Math.sqrt(distance2) + .023*a.phase;
    const turn = Math.atan2(a.x-frame.player.x,a.z-frame.player.z)-a.yaw;
    a.answerTurn = clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-.54,.54);
  }
  const influence = free ? listening && time>=a.answerAt : called;
  a.chanting = !a.relocating && !police && (influence || event === 'chant' || grouping && sway > .4);
  rhythmGoal(a,frame);
  if (influence && !a.scattered) {
    a.morale = Math.min(100, a.morale + 18 * dt);
    a.goal.z -= a.side * .55;
  }
}

function constrain(a, frame, dt=0) {
  const fromX=dt ? a.x : a.railX ?? a.x, fromZ=dt ? a.z : a.railZ ?? a.z;
  if (dt) {
    a.x+=a.vx*dt;
    a.z+=a.vz*dt;
  }
  const x = a.x;
  keepInLane(a, frame.stage, frame.trucks);
  if (frame.blockers?.session?.field || frame.mode==='free') keepByVan(a);
  if (frame.blockers?.session?.field) keepBySupportKarts(a,frame.blockers.session.field);
  if (a.x !== x) a.vx = 0;
  if (a.z < -70 || a.z > 3) {
    a.z = clamp(a.z, -70, 3);
    a.vz = 0;
  }
  if (hasRails(frame.blockers) || frame.mode==='free' && frame.district===toptaniIndex) {
    slideRails(a,fromX,fromZ);
    // The second pass includes every neighbour's separation impulse,
    // including contacts resolved before this actor's turn in the grid.
    if (dt) {
      a.railX=a.x;
      a.railZ=a.z;
    }
  }
}

function senseStreet(a, frame, dt) {
  a.wet = Math.max(0, a.wet - dt);
  a.distress = Math.max(0, a.distress - dt);
  if (frame.event === 'rain') a.wet = 1;
  let slip = false, lateral=0;
  for (const h of frame.hazards) {
    if (h.age < 0) continue;
    const size = frame.effects?.[h.type];
    if (!size) continue;
    if (h.type === 'water') {
      const hit = waterContact(a, h, size);
      if (hit !== 'dry') a.wet = 3.6;
      if (h.directed) {
        if (hit==='slip' && waterImpact(frame.blockers,a,h)) slip=true;
        continue;
      }
      if (hit === 'slip') {slip = true; lateral = a.x-h.x;}
    } else if (((a.x - h.x) / size.width) ** 2 + ((a.z - h.z) / size.depth) ** 2 <= 1) {
      a.distress = .64;
    }
  }
  if (slip && !a.slipping && !a.cooldown && a.slipAge!==0) {
    a.impact = 100;
    a.vz += 2.4;
    if (frame.blockers?.session?.field) {
      a.slipAge=0;
      a.vx+=lateral*.68;
      if (a.side>0 && !a.immune) a.injury=7;
    }
  }
  a.slipping = slip;
}

// A brief response to a nearby encounter alternates with time back in the
// group. Use the last grid sample so all reactions see the same tick. Leave
// the actor's own moving goal intact for the return trip.
function respond(a, dt, busy) {
  a.regroup = Math.max(0, a.regroup - dt);
  if (a.regroup) return;
  const canJoin = !a.fallingBack && a.challenge && a.closing && !busy && !a.duel?.painted && !a.dispersing && !a.distress && a.balance > 25 &&
    (a.x - a.goal.x) ** 2 + (a.z - a.goal.z) ** 2 < 2.6 ** 2;
  if (a.surge > 0) {
    a.surge = canJoin ? Math.max(0, a.surge - dt) : 0;
    if (!a.surge) a.regroup = 1.15 + a.phase * .095;
  } else if (canJoin) {
    const mobile = a.unit === 'shqiponjat' || a.unit === 'operacionalja';
    a.surge = (mobile ? .96 : .58) + a.phase * .04;
  }
}

// A stationary player can share a marcher's swaying destination. Ease the inward
// component of that step down to zero, retaining sideways travel. This also
// works while standing still, when the predictive passing plan has no speed
// to work with. The normal body solver remains in charge of actual contact.
function leaveRoom(a, frame, clearance, dt) {
  const p=frame.player, x=a.x-p.x, z=a.z-p.z;
  const d2=x*x+z*z;
  if (d2>=1.52**2 || d2<.0001 || p.vx*p.vx+p.vz*p.vz>.48**2 ||
      !openContact(frame.blockers,a,p)) return false;
  const d=Math.sqrt(d2);
  const radial=(a.vx*x+a.vz*z)/d;
  const desired=clamp((clearance-d)*3,-1.08,.9);
  if (radial<desired) {
    const change=Math.min(15*dt,desired-radial)/d;
    a.vx+=change*x;
    a.vz+=change*z;
  }
  return true;
}

function move(a, frame, dt, free) {
  const duel = a.duel;
  const owner=frame.blockers?.contact;
  if (unavailableOfficer(a) || owner?.baton?.age>=0 && owner.ownerId===a.id) {
    a.shield=a.surge=a.stance=0;
    a.closing=a.responding=a.chanting=false;
    if (unavailableOfficer(a)) rescueVelocity(a,frame,dt);
    else {
      a.vx=a.vz=0;
      const b=owner.baton;
      // Plant the feet through the strike. Only during recovery can a
      // Career responder take a short step to keep up with the host motor.
      if (frame.blockers.session?.config?.career && a.unit==='fnsh' &&
          b.age>b.wind+b.active+b.follow && !a.fallingBack && openContact(frame.blockers,a,frame.player)) {
        const dx=frame.player.x-a.x, dz=frame.player.z-a.z, d=Math.hypot(dx,dz);
        if (d>.96 && d<=1.24) {
          const step=Math.min(1.1,6*(d-.96))/d;
          a.vx=dx*step;
          a.vz=dz*step;
        }
      }
    }
    if (frame.blockers || frame.recovery) limitStep(a,frame.blockers ?? frame.recovery,dt);
    constrain(a,frame,dt);
    return;
  }
  const intent = duel?.brain;
  const fallen = a.state === 'stumble' || a.state === 'recover' || duel?.fall > 0 || duel?.stun > 0;
  const withPeer = a.supportFor>=0;
  const waiting = a.receiving && !a.divert && !a.lightStep;
  if (withPeer || waiting || a.careRest || a.patient!==noPatient) {
    a.chanting=a.closing=false;
    a.surge=0;
  }
  respond(a, dt, intent || fallen || duel?.action || duel?.reach);
  const light = a.lightStep && lightTarget(a,frame.time);
  const visiting = a.bayIndex >= 0;
  const response = free && a.side<0 && !fallen && !light ? officerRun(frame.blockers,a) : undefined;
  a.responding = !!response;
  const rush = free && a.unit==='fnsh' && frame.blockers?.session?.config?.career &&
    (response || frame.blockers.contact?.ownerId===a.id && !a.fallingBack && !a.dispersing);
  const run = response ?? (a.rush && !a.rush.delay && !a.dispersing && !a.divert &&
    !a.injury && !a.eyeSting && !fallen && !light ? a.rush : undefined);
  if (run && a.rush) a.surge=0;
  if (run?.role==='yield') a.chanting=a.closing=false;
  const fire=a.extinguishing;
  const bay = a.baySide && !a.stance && !run && !a.fallingBack && !fire ? visitBay(a,frame) : undefined;
  if (a.stance || run || a.fallingBack || fire) a.bayIndex = -1;
  const diverted = a.divert>0 || a.patient!==noPatient || withPeer;
  const target = diverted ? a.helpingGoal : light ?? bay ?? (intent?.moving && !a.scattered &&
    (!a.stance || intent.challenge || intent.mode === 'avoid' || frame.blockers?.contact?.replyId === a.id) ? intent : a.goal);
  let dx = target.x - a.x, dz = target.z - a.z, keepingPace=false;
  if (fire) {
    dx=fire.x-a.x;
    dz=fire.z-a.z;
  } else if (a.relocating && !diverted) {
    dx=a.regroupGoal.x-a.x;
    dz=a.regroupGoal.z-a.z;
  } else if (duel?.withdraw > 0) {
    // Ease into a space behind the moving line without leaving the regular
    // avoidance, street, vehicle and building constraints.
    dx = a.goal.x - a.x;
    const rear=frame.focus.z-(frame.ground || 0)-(a.rankGap || 1.75)-a.depth-2.75;
    dz = Math.min(0, Math.max(-69.5,Math.min(a.regroupGoal.z,rear)) - a.z);
  } else if (!diverted && !light && (a.fallingBack || a.retreating || a.joining && frame.time>=a.joinAt)) {
    dx=a.lineGoal.x-a.x;
    dz=a.lineGoal.z-a.z;
  } else if (run) {
    const stop=run.role==='return' ? a.goal : run;
    dx=stop.x-a.x;
    dz=stop.z-a.z;
  } else if (frame.blockers?.session?.mode === 'free' && (frame.blockers.contact?.ownerId === a.id ||
      frame.blockers.contact?.approachId === a.id) &&
      !a.dispersing && !fallen && openContact(frame.blockers,a,frame.player)) {
    // The warning has a short visible approach. Stay in the ordinary
    // locomotion and separation solver and stop at arm's length.
    const x = frame.player.x-a.x, z = frame.player.z-a.z;
    const stop = rush ? .88 : .98;
    const weight = 1-stop/Math.max(stop,Math.hypot(x,z));
    dx = x*weight;
    dz = z*weight;
  } else if (duel?.yieldTime > 0 && !a.dispersing && !duel.reach) {
    // Blend out without snapping the actor back into formation. Keep all
    // separation and street constraints on the ordinary locomotion path.
    const w = Math.min(1,duel.yieldTime*4);
    dx += (duel.yieldX - dx)*w;
    dz += (duel.yieldZ - dz)*w;
  } else if (a.surge && !diverted && !a.stance) {
    const rx = a.nearX - a.x, rz = a.nearZ - a.z;
    const weight = 1 - .62 / Math.max(.62, Math.sqrt(rx * rx + rz * rz));
    dx = dx * .16 + rx * weight;
    dz = dz * .16 + rz * weight;
  } else if ((bay || a.attendingBay && target===a.goal) && !a.injury && !a.eyeSting &&
      !a.stance && !a.dispersing && !a.closing && a.stamina>35) {
    const truck=frame.trucks[bay ? a.bayIndex : a.fleetSlot];
    keepingPace=!!truck?.formation && Math.abs(truck.formation.speed)>.1;
  }
  // Use the last completed neighbourhood sample. A bystander slows and
  // steps out of personal space instead of crowding an existing encounter.
  const bystander = !a.pyramidMove && free && a.side>0 && !run && !a.closing && !a.surge && !a.paired && !diverted && !light &&
    !a.relocating && !a.dispersing && !duel?.action && !duel?.reach;
  if (bystander && a.danger<2) {
    const ux=a.x-a.nearX, uz=a.z-a.nearZ;
    const d=Math.hypot(ux,uz);
    if (d>.001 && d<2) {
      const excess=Math.max(0,-(dx*ux+dz*uz)/d)+2.2*(2-d);
      dx+=ux*excess/d;
      dz+=uz*excess/d;
    }
  }
  let gap = Math.sqrt(dx * dx + dz * dz);
  let pace = a.pace * (a.dispersing ? 1.38 + a.scatter*.29 : a.returning ? 1.24 : a.surge ? 1.28 : 1) * (.55 + .0045 * a.stamina);
  // The moving focus can outpace a slow walker. Let them catch up at a
  // brisk walk and ease back to their own pace before reaching the slot.
  if (bystander && frame.event==='march' && target===a.goal && a.danger>=2 && !a.scattered &&
      !a.helper && !a.injury && !a.eyeSting && !duel?.yieldTime && a.stamina>35) {
    pace+=Math.max(0,2.25-pace)*clamp((gap-1.25)/2,0,1);
  }
  if (fire) pace=4.55;
  else if (a.retiring && a.shuttlePath && !diverted) pace=4.3+.006*a.stamina;
  else if (run) pace=run.speed;
  else if ((a.fallingBack || a.retreating) && !diverted) pace=2.65+.007*a.stamina;
  // A moving cab can outpace the slowest visitor. Close the gap while
  // it's rolling, easing back to a walk before the last step.
  else if (keepingPace) pace+=Math.max(0,3.2-pace)*clamp((gap-.4)/1.1,0,1);
  // Only change intent. The shared movement solver still owns contact,
  // collisions, falls, casualty assistance and the planted-foot gait.
  const stride=a.pyramidMove;
  a.pyramidRunning=false;
  if (stride && !fallen && !diverted && !fire && !a.fallingBack && !a.relocating &&
      !a.retiring && !a.held && !a.paired && !a.custodyPose && !a.injury && !a.extinguishing &&
      !response && owner?.ownerId!==a.id && owner?.approachId!==a.id && !duel?.withdraw && !duel?.action) {
    dx=stride.x-a.x;
    dz=stride.z-a.z;
    gap=Math.hypot(dx,dz);
    pace=stride.speed;
    a.pyramidRunning=pace>=3 && gap>.32;
    a.surge=0;
    a.responding=false;
  }
  const urgent=a.patient===-1 && frame.blockers?.session?.field?.player;
  // Reach an exposed player while the rinse is still useful. Slow down
  // through the same arrival curve for the final step beside the face.
  if (urgent && (urgent.eyeSting || urgent.rescue)) pace=2.95;
  const speed = a.divert>0 ? 1.45 : a.patient!==noPatient ? 1.75 :
    duel?.slow > 0 || a.eyeSting>0 || a.injury>0 ? .46 :
    !run && frame.blockers?.contact?.approachId===a.id ? 1.34 : conditionStride(a.condition);
  // Stay on the ordinary movement and collision clock. Let the patient
  // ease to a stop for the last step of care, then walk back into the group.
  const ease = a.careRest && !diverted && !light ? 1-.68*a.careRest/1.15 : 1;
  const mobile = !fallen && !waiting && !a.paired && !duel?.action;
  const arrive = free && !run && canSettle(a,frame) && target===a.goal && !a.surge && !a.closing && !a.dispersing && !a.relocating &&
    !duel?.withdraw && !duel?.yieldTime && !a.stance && !a.passing.remaining;
  const step = mobile && gap>=(rush ? .07 : .16) ? ease * speed * Math.min(rush ? 12 : a.pyramidRunning ? 5.2 : run || fire ? 2.6 : 1.8, pace / gap) *
    (arrive ? Math.min(1,(gap-.16)/.13) : 1) : 0;
  const blend = 1 - Math.exp(-(fallen ? 3.5 : rush ? 14 : 6.2) * dt);
  // Paired footsteps only after the validated transition into hold.
  // Both actors sample the same velocity on the same fixed step.
  const contact = frame.blockers?.contact;
  const linked = a.paired && !fallen && !waiting && contact?.marcherPhase==='hold' &&
    (a.id===contact.attendingId || a.id===contact.marcherId);
  const plan=a.passing;
  // A stationary walker can take one sideways step. Keep the original
  // goal so they naturally return when Turi has passed.
  const yielding=mobile && yieldingToPlayer(plan);
  const passing=!run && !fire && !a.fallingBack && (step || yielding) && plan.remaining && !diverted && !a.surge && !a.closing && !a.stance
    ? Math.min(1,plan.remaining*6) : 0;
  const forward=step*(1-passing*plan.brake)*(a.motion ? returnStride(a,contact) : 1);
  const lateral=passing*(yielding ? Math.min(1.95,pace*speed) : Math.min(1.28,gap*step*.72));
  a.vx += (dx * forward + lateral*plan.offsetX + (linked ? contact.stepX : 0) - a.vx) * blend;
  a.vz += (dz * forward + lateral*plan.offsetZ + (linked ? contact.stepZ : 0) - a.vz) * blend;
  // Drop any remaining forward stride from a rush or passing manoeuvre.
  if (a.side<0 && (a.relocating || duel?.withdraw)) a.vz=Math.min(0,a.vz);
  // A side-step already in progress needs less room than an idle slot.
  const room=bystander && mobile && !a.helper && !a.injury && !a.eyeSting && !a.careRest &&
    !a.held && !a.distress && !a.scattered && !duel?.yieldTime &&
    leaveRoom(a,frame,yielding && plan.task==='pass' ? .93 : 1.16,dt);
  if ((a.pyramidRunning || fire || a.joining || a.fallingBack || a.retreating || run || room || passing || linked || diverted || waiting || a.careRest || light || bay || visiting || a.attendingBay || a.scattered || a.relocating || a.stance) && frame.blockers) limitStep(a,frame.blockers,dt);
  constrain(a,frame,dt);
}

// Bodies have soft personal space outside solid contact. Contact with an active
// shield extends the front of its collider. The impulse depends on relative
// closing speed, so standing in a group cannot repeatedly trigger a fall.
function shield(a, nx, nz) {
  if (!a.shield) return 0;
  const front = -Math.sin(a.yaw) * nx - Math.cos(a.yaw) * nz;
  return .24 * a.shield * Math.max(0, front);
}

function notice(a, other, distance, touching = false) {
  if (distance >= a.danger) return;
  a.danger = distance;
  a.challenge = !other.dispersing && other.state !== 'stumble' && other.state !== 'recover' &&
    !other.duel?.fall && !other.duel?.reach;
  a.nearX = other.x;
  a.nearZ = other.z;
  a.nearId = touching ? other.id : -1;
  // Keep proximity separate from contact time. This is the same nearest
  // visible opponent from the existing spatial cell, never a second scan.
  a.nearMarcher = other.faction==='marcher' ? other.id : -1;
}

// Use the same sample for body contact and visible NPC decisions. Most of
// the lane is flat, so the normal path needs no temporary points.
export function openContact(s, a, b) {
  if (a.hidden || b.hidden || a.visible === false || b.visible === false ||
      Math.abs((a.level ?? 0) - (b.level ?? 0)) >= .38) return false;
  if (!s?.duel) return true;
  if (!a.level && !b.level) return clearPath(s,a,b);
  return clearPath(s, {x:a.x,y:(a.level ?? 0)+1,z:a.z}, {x:b.x,y:(b.level ?? 0)+1,z:b.z});
}

function collide(a, b, dt, metrics, blockers, free) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const d2 = dx * dx + dz * dz;
  if (d2 > cell * cell) return;
  const distance = Math.sqrt(d2);
  const nx = distance > 0 ? dx / distance : 1, nz = distance > 0 ? dz / distance : 0;
  const opposing = a.side !== b.side;
  const reach = body + (opposing ? shield(a, nx, nz) + shield(b, -nx, -nz) : 0);
  if ((opposing || d2 < 1.65 ** 2) && !openContact(blockers,a,b)) return;
  if (opposing && !unavailableOfficer(a) && !unavailableOfficer(b) &&
      !a.relocating && !b.relocating && !a.held && !b.held && !a.helper && !b.helper && !a.injury && !b.injury && !a.eyeSting && !b.eyeSting) {
    const touching = distance < reach + .08;
    notice(a, b, distance, touching);
    notice(b, a, distance, touching);
    if (touching) {
      a.touching = b.touching = true;
      metrics.contacts++;
    }
  } else if (!opposing) {
    a.neighbours++;
    b.neighbours++;
    if (a.state === 'stumble') b.startled = true;
    if (b.state === 'stumble') a.startled = true;
    // Give a stationary care pair breathing room. Only a bystander yields,
    // so a busy street cannot carry the two participants apart. Retain the
    // ordinary body solver for actual overlap and for the pair itself.
    // Reserve space one step ahead as a volunteer reaches a collapsed
    // walker. Other walkers can give way before blocking the final step.
    const urgent=blockers?.session?.field?.player;
    const priority=free && (urgent?.rescue || urgent?.eyeSting);
    const aidingA = free && a.side>0 && (priority && a.patient===-1 || a.receiving || a.together>0 || a.aiding>0 && !blockers?.session?.field?.mobile);
    const aidingB = free && b.side>0 && (priority && b.patient===-1 || b.receiving || b.together>0 || b.aiding>0 && !blockers?.session?.field?.mobile);
    if (aidingA!==aidingB && distance<1.6) {
      const walker=aidingA ? b : a;
      if (!walker.helper && !walker.held && !walker.paired && !walker.duel?.action &&
          !walker.divert && !walker.injury && !walker.eyeSting && !walker.relocating &&
          walker.supportFor<0 && walker.slipAge<0) {
        const yieldStep=(aidingA ? 1 : -1)*(1.6-distance)*dt*12;
        walker.vx+=nx*yieldStep;
        walker.vz+=nz*yieldStep;
      }
    }
    // Local alignment eases crowd flow without locking anyone to a leader.
    const flow = aidingA || aidingB ? 0 : .6 * dt;
    const dvx = (b.vx - a.vx) * flow, dvz = (b.vz - a.vz) * flow;
    a.vx += dvx; a.vz += dvz;
    b.vx -= dvx; b.vz -= dvz;
  }
  const overlap = reach - distance;
  // A quiet encounter yields space instead of dragging both groups into
  // the same spot. An owned contest keeps the usual body separation.
  const meeting = a.rush?.role==='run' && b.rush?.role==='yield';
  const apart = free && opposing && !meeting && !a.paired && !b.paired && !(a.closing && b.closing);
  const cushion = apart ? 1.94-reach : .32;
  if (overlap < -cushion) return;
  const separation = Math.max(0, overlap) * .5;
  a.x -= nx * separation; a.z -= nz * separation;
  b.x += nx * separation; b.z += nz * separation;
  const speed = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  const impulse = dt * (overlap + cushion) * 9 + (overlap > 0 ? Math.max(0, speed * .62) : 0);
  a.vx -= impulse * nx; a.vz -= impulse * nz;
  b.vx += impulse * nx; b.vz += impulse * nz;
  if (overlap > 0 && speed > 1.15) {
    a.impact = Math.max(a.impact, speed * (opposing ? 30 : 14));
    b.impact = Math.max(b.impact, speed * (opposing ? 30 : 14));
  }
}

// Camera yaw is clockwise from -Z. Callers without a camera retain the
// facing assumption from their preview frames.
export function facesContact(yaw, from, to) {
  if (!Number.isFinite(yaw)) return true;
  const dx = to.x - from.x, dz = to.z - from.z;
  return dx * Math.sin(yaw) - dz * Math.cos(yaw) >= .32 * Math.hypot(dx, dz);
}

// Dwell belongs to a continuous, eligible contact. Time spent in a truce,
// interruption, other encounter or inactive district cannot bank a later one.
function canPress(a, frame) {
  const s = frame.blockers, v = a.duel;
  return s?.session?.mode === 'free' && frame.event !== 'calm' && frame.event !== 'disperse' &&
    s.session.camera?.kind !== 'spectator' && s.session.camera?.kind !== 'overview' &&
    a.id !== s.contact?.ownerId && !a.extinguishing && !unavailableOfficer(a) && !a.fallingBack && !a.relocating && !a.injury && !a.held && !a.paired && !a.dispersing &&
    a.state !== 'stumble' && a.state !== 'recover' && !v?.stun && !v?.fall &&
    !v?.painted && !v?.rejoin && !v?.withdraw && !v?.action;
}

function meetPlayer(a, frame, metrics, responder, dt) {
  if (frame.blockers?.session?.field?.player.rescue) {
    a.playerPress=0;
    a.playerTouch=false;
    // Keep an open space for the volunteer without moving a downed Turi.
    const dx=a.x-frame.player.x, dz=a.z-frame.player.z, d=Math.hypot(dx,dz);
    if (d<1.25 && d>0 && !a.helper && !a.paired && !a.duel?.fall && !a.boarding) {
      const weight=(1.25-d)*dt*14/d;
      a.vx+=dx*weight; a.vz+=dz*weight;
    }
    return;
  }
  const p = frame.player;
  const dx = p.x - a.x, dz = p.z - a.z;
  const d2 = dx * dx + dz * dz;
  const ally = a.side > 0;
  if (ally && !a.relocating && !a.held && d2 < 3.6 ** 2) metrics.nearby++;
  const pressing = a.playerPress;
  const touching = a.playerTouch;
  a.playerPress = 0;
  a.playerTouch = false;
  if (d2 > 4 || !openContact(frame.blockers,a,p)) return;
  const distance = Math.sqrt(d2);
  const nx = distance > 0 ? dx / distance : 0, nz = distance > 0 ? dz / distance : -a.side;
  const reach = body + (ally ? 0 : shield(a, nx, nz));
  const guarded = frame.guard && facesContact(frame.playerFacing,p,a);
  if (!ally && !a.relocating && !unavailableOfficer(a)) {
    if (responder === a) notice(a, p, distance);
    else a.danger = Math.min(a.danger, distance);
    if (!a.duel?.withdraw && !a.duel?.painted && !a.paired) {
      const pressure = clamp((2 - distance) / (2 - reach), 0, 1) * (a.surge ? 1.16 : 1);
      if (!guarded && pressure > 0) metrics.unbraced = true;
      const weight = pressure * (guarded ? .32 : .72);
      metrics.pressure += weight;
      metrics.pressureX += weight * nx;
      metrics.pressureZ += weight * nz;
    }
    if (distance < reach + .14) {
      metrics.touching = a.touching = true;
      a.playerTouch = touching;
      // Only Turi's own continued forward motion counts. Standing still,
      // brushing past, or being approached by an officer is not a push.
      const s = frame.blockers;
      if (canPress(a,frame) && !frame.guard && !s.session.dash && !s.contact?.risk &&
          !s.contact?.respite && !s.contact?.alertRest && !s.contact?.replyTime &&
          !s.duel?.player?.fall && !s.duel?.player?.stun &&
          p.vx*nx + p.vz*nz < -.55) a.playerPress = pressing + dt;
      // One shared impulse on a fresh action. Both bodies give ground.
      // Holding through a tight crowd cannot repeat the impulse.
      if (frame.push && !metrics.pushed && a.state !== 'stumble' && a.state !== 'recover' &&
          facesContact(frame.playerFacing,p,a)) {
        const impulse = 2.9 - .95 * a.shield;
        a.vx -= impulse * nx;
        a.vz -= impulse * nz;
        p.vx += impulse * nx * .48;
        p.vz += impulse * nz * .48;
        a.impact = Math.max(a.impact, 42);
        metrics.pushed = true;
        metrics.pushedId = a.id;
      }
    }
  }
  if (distance >= reach) return;
  const live = !ally && frame.blockers?.session?.mode === 'free';
  const share = guarded ? .06 : ally ? .13 : live ? .72 : .36;
  const overlap = reach - distance;
  p.x += nx * overlap * share; p.z += nz * overlap * share;
  a.x -= nx * overlap * (1 - share); a.z -= nz * overlap * (1 - share);
  const speed = Math.max(0, (a.vx - p.vx) * nx + (a.vz - p.vz) * nz);
  const impulse = Math.min(4, speed * 1.08);
  p.vx += nx * impulse * share; p.vz += nz * impulse * share;
  a.vx -= nx * impulse * (1 - share); a.vz -= nz * impulse * (1 - share);
  // The two bodies exchange momentum every step, but sustaining a push
  // must not spend the officer's full balance again on every fixed tick.
  if (!live || !touching) a.impact = Math.max(a.impact, impulse * (ally ? 11 : 28));
  // Retain the peak only. Overlapping neighbours cannot charge the
  // same collision again in one step or during sustained contact.
  if (live && !touching && !guarded && !a.paired && !a.relocating && !a.duel?.withdraw) {
    metrics.collision=Math.max(metrics.collision,impulse);
  }
  a.playerTouch = live;
}

function react(a, frame, dt, free) {
  const speed2 = a.vx * a.vx + a.vz * a.vz;
  const stress = a.touching ? 22 : a.distress ? 15 : a.danger < 2 ? 7 : 0;
  a.tension += (scale(frame.tension + stress - Math.min(6, a.neighbours)) - a.tension) * dt;
  a.stamina = scale(a.stamina + dt * (a.touching ? -7 : speed2 > 2.25 ? -3 : 6));
  a.morale = scale(a.morale + dt * (.24 * (65 - a.morale) + Math.min(5, a.neighbours) - stress * .25));
  a.resolve = scale(a.resolve + dt * (.17 * (a.morale - a.resolve) - stress * .2));
  a.balance = Math.max(0, Math.min(100, a.balance + dt * (a.touching ? -9 : 29)) - a.impact);
  a.cooldown = Math.max(0, a.cooldown - dt);
  if (unavailableOfficer(a)) {
    a.contactTime=a.shield=0;
    a.contactId=-1;
    change(a,a.knockedOut ? 'react' : speed2>.08 ? 'walk' : 'idle');
    return;
  }
  const duel = a.duel;
  const id = a.side < 0 && a.touching && a.challenge && canPress(a,frame) ? a.nearId : -1;
  a.contactTime = id < 0 ? 0 : id === a.contactId ? a.contactTime + dt : dt;
  a.contactId = id;
  const ready = !duel?.withdraw && !a.extinguishing && a.unit === 'fnsh' && !a.dispersing && !a.cooldown
    ? (duel?.brain ? duel.guard : Math.max(a.stance,shieldReadiness(a.danger))) : 0;
  a.shield += (ready - a.shield) * (1 - Math.exp(-7 * dt));
  a.stateTime += dt;
  if (a.state === 'stumble') {
    if (a.stateTime >= stumble) change(a, 'recover');
    return;
  }
  if (a.state === 'recover' && a.stateTime < recover) return;
  if (!a.balance && !a.cooldown) {
    // Charge a fall in sustained body contact once, on the transition.
    // The separate action solver owns any simultaneous hit reaction.
    if (frame.blockers?.tour?.contest && !a.immune && a.touching && duel?.health>0 && !duel.reaction &&
        !duel.stun && !duel.fall && !duel.withdraw && !a.relocating && !a.regroupRest) {
      duel.health=Math.max(1,duel.health-(a.stamina<25 ? 16 : 10));
      noteCollision(a.condition);
      a.resolve=scale(a.resolve-8);
    }
    a.cooldown = 3;
    a.balance = 100;
    change(a, 'stumble');
    return;
  }
  const flinch = a.lightStep && frame.time < a.lightStep.start;
  if (flinch || duel?.stun > 0 || duel?.reaction > 0 || a.distress || a.startled ||
      a.impact > 30 || a.state === 'react' && a.stateTime < .31) change(a, 'react');
  else if (a.dispersing) change(a, 'disperse');
  else if (a.touching || a.paired || duel?.action) change(a, 'contact');
  else if (a.chanting) change(a, 'chant');
  else if (a.bayIndex < 0 && (frame.event === 'gather' || frame.event === 'arrival')) change(a, 'gather');
  else change(a, speed2 > .08 ? 'walk' : 'idle');
  // Keep the shoulders facing the gathering through shuffles. Let the reverse gait
  // take a step back. Use separate start/stop speeds to avoid oscillation.
  const ordinary=free && !a.dispersing && !a.surge && !a.paired && !a.touching &&
    !a.helper && !a.lightStep && !a.receiving && !a.together && a.supportFor<0 &&
    !a.relocating && !a.injury && !a.eyeSting && !duel?.action && !duel?.brain?.looking &&
    (a.side>0 || !a.closing && !duel?.withdraw && !duel?.reach);
  a.travelling=ordinary && speed2>(a.travelling ? .58**2 : 1.04**2);
  const facing = a.pyramidRunning && speed2>.23 ? Math.atan2(-a.vx,-a.vz) :
    a.extinguishing ? a.extinguishing.yaw :
    a.lightStep && a.lightStep.end > frame.time && speed2 > .23 ? Math.atan2(-a.vx,-a.vz) :
    a.responding ? Math.atan2(a.x-frame.player.x,a.z-frame.player.z) :
    a.rush && !a.rush.delay && !a.paired && !a.touching && speed2>.23 ? Math.atan2(-a.vx,-a.vz) :
    a.fallingBack && !a.divert && speed2<1 ? Math.PI :
    (a.receiving || a.supportFor>=0 || a.together) && !a.divert ? a.assistYaw :
    duel?.withdraw > 0 ? Math.PI : duel?.action ? -duel.facing : duel?.brain?.looking ? -duel.brain.heading :
    a.stance > .15 ? Math.PI : a.surge && a.challenge ? Math.atan2(a.x - a.nearX, a.z - a.nearZ) :
    ordinary && !a.travelling && a.bayIndex < 0 ? (a.side<0 ? Math.PI+.29*a.vx : -.34*a.vx) :
    (ordinary ? a.travelling : speed2 > .23) && !a.touching ? Math.atan2(-a.vx, -a.vz) :
    a.bayIndex >= 0 ? Math.PI-a.baySide*(.65+.26*Math.sin(frame.time+a.phase)) : a.side < 0 ? Math.PI : 0;
  const turn = facing - a.yaw;
  const angle=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-6*dt));
  a.yaw+=ordinary ? clamp(angle,-4.2*dt,4.2*dt) : angle;
}

export function stepCrowd(crowd, frame, dt) {
  if (!(dt > 0)) return;
  const { agents, heads, next, metrics } = crowd;
  const camera = frame.camera ?? frame.player;
  const free = frame.mode === 'free' || frame.blockers?.session?.mode === 'free';
  stepRhythm(crowd,frame,dt);
  readLightCues(crowd,frame,nearbyActors);
  if (free) {
    stepRescue(crowd,frame,dt,nearbyActors,openContact);
    stepCustody(frame.blockers ?? frame.recovery,dt);
    stepOfficerFire(crowd,frame,dt,openContact);
    stepRegroup(crowd,frame,dt,nearbyActors,openContact);
    stepLine(crowd,frame,dt);
    stepGathering(crowd,frame,nearbyActors,openContact);
    stepBarrier(crowd,frame,dt);
    stepRun(crowd,frame,dt,openContact);
    readPassing(crowd,frame,dt,nearbyActors,openContact);
  }
  heads.fill(-1);
  metrics.contacts = metrics.nearby = metrics.stumbles = metrics.tension = metrics.meanMorale = 0;
  metrics.collision = metrics.pressure = metrics.pressureX = metrics.pressureZ = metrics.pairs = metrics.decisions = 0;
  metrics.touching = metrics.pushed = metrics.unbraced = false;
  metrics.pushedId = -1;
  let responder = null, closest = cell * cell;
  for (const a of agents) {
    a.touching = a.startled = false;
    // The passage runs outside the street grid. Neither project a person
    // back onto the kerb nor insert an out-of-range cell into the row above.
    if (a.mounted || a.inTransit || a.boarding || a.rescue || a.pole) {
      a.cell=next[a.id]=-1;
      a.playerTouch=false;
      a.neighbours=a.impact=0;
      continue;
    }
    if (a.lightStep && (a.lightStep.ready <= frame.time || unavailableOfficer(a))) a.lightStep = undefined;
    if (a.held) {
      a.heldTime = Math.max(0, a.heldTime - dt);
      a.held = a.heldTime > 0;
    }
    if (a.starBreak > 0) a.starBreak = Math.max(0, a.starBreak - dt);
    a.neighbours = a.impact = 0;
    const viewDistance = (a.x - camera.x) ** 2 + (a.z - camera.z) ** 2;
    const interval = viewDistance < 9 ** 2 ? 1 : viewDistance < 21 ** 2 ? 3 : 7;
    const playerDistance = (a.x - frame.player.x) ** 2 + (a.z - frame.player.z) ** 2;
    if (a.lightStep || crowd.event !== frame.event || (crowd.tick + a.id) % interval === 0 || playerDistance < 25) {
      decide(a, frame, playerDistance, dt, free);
      metrics.decisions++;
    }
    if (frame.blockers?.session?.field) avoidWave(a,frame,dt);
    else if (frame.mode==='free') {
      if (a.condition) tickCondition(a.condition,a,dt);
      a.injury=Math.max(0,a.injury-dt);
      a.eyeSting=Math.max(0,a.eyeSting-dt);
      a.slipAge=-1;
    }
    senseStreet(a, frame, dt);
    move(a, frame, dt, free);
    a.danger = 10;
    a.nearMarcher = -1;
    a.challenge = false;
    // At most one actor answers a player call. The rest interact with
    // nearby NPCs, even if the player is standing in the crowd.
    if (frame.action && !frame.guard && !frame.push && a.side < 0 &&
        playerDistance < closest && !unavailableOfficer(a) && !a.dispersing && !a.duel?.reach && !a.duel?.withdraw && !a.duel?.painted) {
      responder = a;
      closest = playerDistance;
    }
    a.cell = cellIndex(a);
    next[a.id] = heads[a.cell];
    heads[a.cell] = a.id;
  }
  for (const a of agents) {
    if (a.mounted || a.inTransit || a.boarding || a.rescue || a.pole) {
      if (a.motion) stepOfficerMotion(a,frame.blockers?.contact,dt,frame.player);
      metrics.tension+=a.tension;
      metrics.meanMorale+=a.morale;
      continue;
    }
    for (let row = a.cell - columns; row <= a.cell + columns; row += columns) {
      for (let key = row - 1; key <= row + 1; key++) {
        // Lists are descending by id. Stop on self to visit a pair only once.
        for (let i = heads[key]; i > a.id; i = next[i]) {
          metrics.pairs++;
          collide(a, agents[i], dt, metrics, frame.blockers, free);
        }
      }
    }
    meetPlayer(a, frame, metrics, responder, dt);
    constrain(a, frame);
    react(a, frame, dt, free);
    if (a.motion) stepOfficerMotion(a,frame.blockers?.contact,dt,frame.player);
    else if (a.gait) stepMarcherGait(a,dt);
    if (a.patient!==noPatient && !a.divert) {
      const turn=a.assistYaw-a.yaw;
      a.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-16*dt));
    }
    if (a.state === 'stumble') metrics.stumbles++;
    metrics.tension += a.tension;
    metrics.meanMorale += a.morale;
  }
  metrics.pressure = Math.min(1, metrics.pressure);
  // During a short exchange the shared tag collider supplies the hit
  // reaction. Incidental overlap alone must not cancel every wind-up.
  if (frame.blockers?.duel?.player?.action?.kind === 'pad') {
    metrics.pressure = Math.min(.6,metrics.pressure);
  }
  metrics.tension /= agents.length;
  metrics.meanMorale /= agents.length;
  crowd.tick++;
  crowd.event = frame.event;
}
