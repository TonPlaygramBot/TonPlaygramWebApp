import { advanceDispersalBaton, stepObservedBatons } from './dispersalBaton.mjs';
export { requestDispersalBaton, stepObservedBatons } from './dispersalBaton.mjs';
import {beginIgnition, advanceGesture} from './festivalIgnition.mjs';
// Color clash is opt-in. Its IDs are independent of street art, the shared
// rally ball, and the save file. Positions are in the local street frame.
import { noteHeat, noteIncident, regroupLoad } from './recovery.mjs';
import { pressureOfficer, recoverOfficer } from './officerCondition.mjs';
import { debit } from './impactCost.mjs';
import { ignition } from './vehicleFire.mjs';
import { seats, quadCentre } from './quadSeats.mjs';
import { careerKneeHit, knockDown, legInjury, unavailableOfficer } from './evacuation.mjs';
import { isClub, arcadeGrip,staffTip } from './arcadeGrip.mjs';
import { loseShield } from './equipmentDrops.mjs';
import { withdrawToVan } from './vanWithdrawal.mjs';
import { createVan } from './parkedVan.mjs';
import { sweep, clearPath, exposedHelper } from './arcadePhysics.mjs';
import { answer, cancelNovaReply, giveColours, groupContact, invite, newChorus, reprise } from './crowdChorus.mjs';
import { thinkArcade, stepWard, signalLine } from './arcadeMind.mjs';
import { applySurgeZone, flareDistanceSq } from './surgeZone.mjs';
import { cameraInput, turnCamera } from './sessionCamera.mjs';
import { canPlayNeon, linkPaint, neonActive, paintContact } from './neon.mjs';


import { startLight } from './mistLight.mjs';
import { contactResponse, pepperExposure } from './playerResponse.mjs';
import { createDroneState, markStreet, followBursts, novaPulses, pulseInterval, novaStock, statusLabel } from './streetStatus.mjs';
import { chorusInterval, chorusPulses, novaFlight, novaSkyHeight } from './nova.mjs';
export { novaPulses };
export const chainWindow = 4;

export const kits = {
  pad:   { wind: .32, active: .24, follow: .18, recovery: .36, cost: 11, points: 14, balance: 31, radius: .30 },
  chalk: { wind: .38, active: .13, follow: .22, recovery: .34, cost: 9, points: 12, balance: 24, radius: .115 },
  ink:   { wind: .24, active: .12, follow: .16, recovery: .48, cost: 7, points: 9, balance: 18, radius: .09 },
  bloom: { wind: .45, active: .15, follow: .26, recovery: .54, cost: 14, points: 8, balance: 21, radius: .14 },
  flare: { wind: .41, active: .17, follow: .29, recovery: .49, cost: 12, points: 0, balance: 0, radius: .11 },
  nova:  { wind: .23, active: novaPulses*pulseInterval, follow: .18, recovery: .46, cost: 16, points: 0, balance: 23, radius: .075 }
};
// Both melee items belong to Career only. Keep the original six
// entries for legacy games, NPC loadouts and the challenge generator.
const club={wind:.26,active:.21,follow:.2,recovery:.3,cost:14,points:18,balance:32,radius:.055};
export const careerKits = {...kits,staff:club,bat:club};
/** @typedef {keyof typeof careerKits} Kit */
/** @typedef {{x:number,y:number,z:number}} Spot */
/** @typedef {{id:number,author:number,kind:Kit,age:number,batonTarget?:number,batonZone?:'head'|'body'|'leg',batonYaw?:number,attackOrigin?:{x:number,z:number},ignition?:number,skin?:number,releasing?:boolean,phase:'wind'|'active'|'follow'|'recover',charge:number,wind:number,active:number,follow:number,recovery:number,spent:boolean,resolved:boolean,targets:(number|string)[],time:number,hand:Spot|null,group?:boolean,round?:number,lead?:boolean,point?:Spot,combo?:number,pulses?:number,novaBeat?:number,volley?:{id:number,scored:boolean},variant?:'press'|'jab'|'feint'|'mist'}} Action */
/** @typedef {ReturnType<typeof pose>} ArcadePose */
/** @typedef {{x:number,z:number,facing:number,life:number,panelZ?:number}} PaintMark */
/** @typedef {{id:number,author:number,age:number,kind:Kit,attackOrigin?:{x:number,z:number},material:string,result:string,dx:number,dz:number,nx?:number,nz?:number,target:number|null,time:number,points:number,novaBeat?:number,airburst?:boolean,head?:boolean,leg?:boolean,group?:boolean,pebble?:boolean,paint?:PaintMark,variant?:'press'|'jab'|'feint'|'mist',vehicle?:number,van?:boolean,drone?:boolean,obstacle?:number,panelReset?:boolean} & Spot} Effect */
/** @typedef {{age:number,kind:Kit,vx:number,vy:number,vz:number,gravity:number,life:number,action:Action,resting:boolean} & Spot} Shot */
/** @typedef {{type:string,kind?:Kit|null,x?:number,y?:number}} Command */
const clamp = n => Math.max(0, Math.min(100, n));
const approach = (t, dt) => Math.max(0, t - dt);
const isFirst = s => s.session ? s.session.camera.kind === 'first' : s.view.enabled;

export function pose(facing) {
  return {
    careerLighter:false, gloveBusy:false, selected: /** @type {Kit|null} */ (null), action: /** @type {Action|null} */ (null),
    brain: /** @type {import('./arcadeMind.mjs').ArcadeBrain|undefined} */ (undefined),
    surge: /** @type {import('./surgeZone.mjs').Surge | undefined} */ (undefined),
    gripHit: /** @type {{head:boolean, legHit:import('./arcadePhysics.mjs').LegHit|null}|null} */ (null),
    withdraw:0, flareCue:0, flareAge:0, flareSources:/** @type {number[]} */ ([]), rejoin:0, groupLoad:0, volleyLoad:0,
    batonContact: /** @type {{at:number,count:number,collapsed:boolean}|undefined} */ (undefined),
    contactSpan:0, contactSide:0, contactZone:'', softContact:false, panelHit:0, novaBrace:0, lastRound:0, yieldTime:0, yieldX:0, yieldZ:0,
    shieldShock:0, shieldLost:false, painted: false, turn: 0, panelTags: 0, panelRest: 0, guard: 0, panelDown: false, reach: 0, reaction: 0, dx: 0, dz: 0, stun: 0, fall: 0, immunity: 0,
    dash: 0, cooldown: 0, slow: 0, rest: 0, facing, pitch: 0, health: 100, armor: 0, stamina: 100, balance: 100, morale: 80,
    prevX: /** @type {number|undefined} */ (undefined), prevZ: /** @type {number|undefined} */ (undefined),
    ammo: /** @type {{chalk:number,ink:number,bloom:number,flare:number,nova:number,staff?:number,bat?:number}} */ ({ chalk: 12, ink: 16, bloom: 5, flare: 6, nova: novaStock })
  };
}

export function startArcade(session, contact) {
  // Each array index is the actor's permanent ID. Store references, not
  // copies, so the body used by physics is the one the local cast draws.
  const actors = session ? session.crowd.agents : [...contact.officers, ...contact.support, ...contact.followers];
  for (const a of actors) {
    a.duel = pose(-a.yaw);
    if (a.faction === 'police') a.duel.armor = 20;
  }
  if (session?.mode==='free') giveColours(actors,session.config.seed);
  const practice = session?.mode === 'sandbox' ? session.config.practice : undefined;
  const partner = practice ? actors.find(a => a.faction === 'police').id : -1;
  if (partner >= 0) {
    const a = actors[partner];
    a.x = 0;
    a.z = -1.38;
  }
  const pane = -.8;
  const walls = practice === 'panel' ? [{ minX:-.95, maxX:.95, minY:0, maxY:2.05,
    minZ:pane-.025, maxZ:pane+.025, material:'glass' }] : [];
  return {
    // Free Protest keeps the existing inventory slot and grip animation.
    // Older challenges retain their colour tokens and paint objectives.
    pebbles: session?.mode === 'free',
    van: session?.mode === 'free' ? createVan(session.config.district) : undefined,
    player: pose(0), chorus:newChorus(), light:startLight(), drone:createDroneState(session?.mode==='free'), actors, engaged: false, partner, walls, practice,
    serial: 0, score: 0, message: '', messageTime: 0, held: false, defending: false,
    chain: 0, bestChain: 0, chainTime: 0,
    mappedBins: /** @type {Array<{fixture:string,x:number,z:number}>} */ ([]),
    obstacles: /** @type {import('./streetObstacles.mjs').StreetObstacle[]} */ ([]),
    obstacleClock: 0, obstacleWave: 0,
    yaw: 0, pitch: -.045, commands: /** @type {Command[]} */ ([]),
    shots: /** @type {Shot[]} */ ([]), effects: /** @type {Effect[]} */ ([]),
    sounds: /** @type {(Effect|{kind:'quadLaunch',result:'chime',material:'',x:number,z:number})[]} */ ([]), last: /** @type {Effect|null} */ (null),
    zones: /** @type {Array<Spot & {author:number,id:number,age:number,life:number,radius:number,cosmetic?:boolean,kind?:'flare',attached?:'vehicle'|'bin',owner?:string,yaw?:number}>} */ ([]),
    bob:false, shake:false
  };
}

function note(d, message) {
  d.message = message;
  d.messageTime = 1.15;
}

export function gripPoint(actor, pose, calm = false) {
  const g = arcadeGrip(pose, calm);
  const sn = Math.sin(pose.facing), cs = Math.cos(pose.facing);
  return { x: actor.x + sn*g.forward + cs*g.right, y:g.height, z:actor.z - cs*g.forward + sn*g.right };
}

function report(s, a, result, contact, points = 0, canAffect = true) {
  const d = s.duel;
  if (a.resolved) return;
  a.resolved = true;
  const first = contact.target != null && !a.targets.includes(contact.target);
  if (first) a.targets.push(contact.target);
  // Sample the accepted simulation result once, including actions that
  // share their contact list. Never create a second hit from the pose.
  if (first && s.session?.mode === 'free' && a.kind !== 'bloom' && a.variant !== 'mist' &&
      (contact.material === 'body' || contact.material === 'shield') &&
      (result === 'hit' || result === 'blocked')) {
    const actor = d.actors[contact.target];
    const v = contact.target === -1 ? d.player : actor?.duel;
    if (v?.reaction) {
      v.contactSpan = v.reaction;
      v.softContact = !points && v.armor > 0;
      signalLine(s,actor);
    }
  }
  const e = { id:a.id, kind:a.kind, author:a.author, variant:a.variant, age:0, time:s.elapsed, points, ...(a.group ? {group:true} : {}), ...contact, result };
  if (s.session?.config?.career && (result==='hit' || result==='blocked')) {
    // Melee actions (including the staff) resolve without a release.
    const actor=a.author===-1 ? s.player : d.actors[a.author];
    if (a.author===-1 || actor?.faction==='marcher') e.attackOrigin=a.attackOrigin ?? {x:actor.x,z:actor.z};
  }
  if (a.novaBeat != null) e.novaBeat = a.novaBeat;
  if (d.pebbles && a.kind === 'ink') e.pebble = true;
  if (first && canAffect) noteIncident(s,e);
  if (result !== 'interrupted') {
    if (e.material || e.airburst) {
      if (d.effects.length >= 24) d.effects.shift();
      d.effects.push(e);
    }
    if (d.sounds.length >= 24) d.sounds.shift();
    d.sounds.push(e);
  }
  if (e.target === -1 && a.kind === 'pad' && (result === 'blocked' || result === 'hit' && a.variant !== 'mist'))
    contactResponse(s.feedback,e.dx,e.dz,result === 'blocked');
  if (a.author === -1 || e.target === -1) {
    d.last = e;
    const feedback = e.airburst ? 'Fishekzjarrë në qiell' : e.panelReset ? 'Shield resting' :
      a.kind === 'flare' && e.material === 'asphalt' ? 'Unaza e flakës' :
      (a.kind === 'nova' || a.kind === 'flare') && result === 'hit' ? 'Kontakt' :
      e.vehicle != null && a.kind === 'bloom' ? 'Festival colour +1' :
      result === 'hit' && (a.kind === 'bloom' || a.kind === 'pad' && a.author === -1) ? 'Colour tag' :
      result === 'blocked' ? 'Blocked' : result === 'hit' ? (points ? 'Tag −' + points : 'Armor') :
      result === 'interrupted' ? 'Cancelled' : 'Miss';
    note(d, (a.author === -1 && result!=='interrupted' && statusLabel(s,e)) || (a.author === -1 ? '' : 'Incoming · ') + feedback + (e.material ? ' · ' + e.material : ''));
  }
}

function interrupt(s, actor, state) {
  const a = state.action;
  if (!a || a.spent && a.kind !== 'pad' && !isClub(a.kind) && a.kind !== 'nova') return;
  if (!a.resolved && !(a.kind === 'nova' && a.spent))
    report(s, a, 'interrupted', {x:actor.x,y:1,z:actor.z,dx:0,dz:0,material:'',target:null});
  state.action = null;
  state.rest = .17;
}

// Pause, loss of pointer capture and menu transitions release all latches.
// Objects already in the world are independent. A pause freezes their clock.
export function cancelArcade(s) {
  const d = s.duel;
  d.held = d.defending = false;
  d.commands.length = d.sounds.length = 0;
  d.player.guard = 0;
  if (d.player.action?.phase === 'wind' || d.player.action?.kind === 'nova') interrupt(s, s.player, d.player);
}

/** @param {Command} command */
export function commandArcade(s, command) {
  if (s.civic || s.outcome || s.contact.surrenderTime || s.session?.camera.kind === 'spectator') return;
  const q = s.duel.commands, prev = q[q.length-1];
  // A captured control can unmount after pause has already cleared the
  // latch. Ignore that second release without discarding same-frame taps.
  if (!prev && ((command.type === 'cancel' && !s.duel.held && s.duel.player.action?.phase !== 'wind' &&
      s.duel.player.action?.kind !== 'nova') ||
      (command.type === 'guardOff' && !s.duel.defending))) return;
  if (command.type === 'aim' && prev?.type === 'aim') {
    prev.x += command.x;
    prev.y += command.y;
  } else q.push({ ...command });
}

const gestures = /** @type {const} */ (['press', 'jab', 'feint', 'mist']);

function start(s, state, author, kind) {
  const spec = s.session?.config?.career ? careerKits[kind] : kits[kind];
  if (!spec || state.gloveBusy || (author>=0 && (state.painted || unavailableOfficer(s.duel.actors[author]))) ||
      state.action || state.stun || state.rest || state.fall || state.dash ||
      state.stamina < spec.cost || state.reach > 0) return false;
  if (kind !== 'pad' && state.ammo[kind] <= 0) {
    if (author === -1) note(s.duel, 'Empty · switch kit');
    return false;
  }
  state.guard = 0;
  state.action = { id:++s.duel.serial, author, kind, age:0, phase:'wind', time:s.elapsed,
    ...spec, charge:0, spent:false, resolved:false, targets:[], hand:null };
  beginIgnition(state);
  // Shorten only the idle tail of the player's two arcade gestures.
  // Contact, release, interruption and the NPC response clock are unchanged.
  if (author === -1 && s.duel.pebbles && (kind === 'chalk' || kind === 'ink'))
    state.action.recovery = .14;
  // Keep aim, guard, steering and release timing responsive. A tired
  // participant needs a little longer before starting the next action.
  const load=author===-1 ? s.tour?.care?.load : s.duel.actors[author]?.condition?.load;
  if (load>=regroupLoad) state.action.recovery+=.35*load;
  if (kind === 'nova') {
    state.action.pulses = 0;
    state.action.volley = {id:state.action.id, scored:false};
  }
  if (author >= 0 && s.duel.actors[author]?.faction === 'police') {
    state.action.variant = state.brain?.response ?? gestures[(author + state.turn++) % gestures.length];
  }
  s.duel.engaged = true;
  return true;
}

function select(s, kind) {
  if(isClub(kind) && (!s.session?.config?.career || !s.duel.player.ammo[kind])) return;
  const d = s.duel, p = d.player, u = s.session;
  if (p.action && p.action.phase !== 'wind' || s.art || s.cheer.age >= 0 ||
      u?.item.phase === 'passing' || u?.camera.kind === 'overview') return;
  if (neonActive(s.neon) && (kind !== 'ink' || !canPlayNeon(s, 'paintball'))) return;
  linkPaint(s, kind);
  if (p.action) interrupt(s, s.player, p);
  if (kind && u?.item.phase === 'equipped') {
    u.item.phase = 'packed';
    u.item.poseAge = -1;
  }
  d.held = d.defending = false;
  if (u) {
    u.camera.arcade = !!kind;
    if (kind && !p.selected) u.camera.pitch = -.045;
    if (!kind && u.camera.kind !== 'first') u.camera.pitch = Math.min(-.2,u.camera.pitch);
  }
  p.selected = kind;
  d.messageTime = 0;
}

export function aimArcade(s, x, y) {
  if (s.session) {
    const c = s.session.camera;
    if (c.arcade) return turnCamera(c,x,y);
    // A preview can still set an angle before equipping an item.
    c.yaw = Math.atan2(Math.sin(c.yaw+x),Math.cos(c.yaw+x));
    c.pitch = Math.min(.72, Math.max(-.94, c.pitch+y));
  } else {
    const d = s.duel;
    d.yaw = Math.atan2(Math.sin(d.yaw+x),Math.cos(d.yaw+x));
    d.pitch = Math.min(.72, Math.max(-.94, d.pitch+y));
  }
}

// Consume button edges exactly once before movement, even with nine substeps.
export function prepareArcade(s, input, dt) {
  const d = s.duel, p = d.player, u = s.session;
  if (s.civic) return input;
  p.stamina = s.stamina;
  p.armor = s.armor;
  d.messageTime = approach(d.messageTime,dt);
  d.chainTime = approach(d.chainTime,dt);
  if (!d.chainTime) d.chain = 0;
  const observer = u?.camera.kind === 'spectator' || u?.camera.kind === 'overview';
  const busy = s.stagger > 0 || s.slip.age >= 0 && s.slip.age < 1.1 || p.stun || p.fall;
  let dodge = false;
  if (observer) cancelArcade(s);
  for (const cmd of d.commands) {
    if (cmd.type === 'select') select(s, cmd.kind);
    if (!p.selected) continue;
    if (cmd.type === 'aim') aimArcade(s, cmd.x, cmd.y);
    if (cmd.type === 'guardOn') d.defending = true;
    if (cmd.type === 'guardOff') d.defending = false;
    if (cmd.type === 'down' && !busy && !d.held) d.held = start(s, p, -1, p.selected);
    if (cmd.type === 'up' || cmd.type === 'cancel') d.held = false;
    if (cmd.type === 'cancel' && (p.action?.phase === 'wind' || p.action?.kind === 'nova')) interrupt(s,s.player,p);
    if (cmd.type === 'dodge' && u) dodge = true;
    if (cmd.type === 'dodge' && !busy && !u && !p.cooldown && s.stamina >= 18) {
      p.dash = .22;
      p.cooldown = 1.1;
      s.stamina -= 18;
    }
  }
  d.commands.length = 0;
  if (!p.selected && !p.action && !p.stun && !p.fall && !p.slow) return input;
  const frame = { ...input };
  const guard = !observer && (d.defending || frame.guard);
  if (u && !observer) { frame.guard = guard; frame.dodge ||= dodge; }
  if (busy || guard || p.dash || frame.dodge) {
    interrupt(s, s.player, p);
    d.held = false;
  }
  if (p.selected && !observer) {
    frame.art = frame.neon = undefined;
    frame.cheer = frame.use = false;
    if (frame.lookX || frame.lookY) aimArcade(s,(frame.lookX || 0)*dt*2,(frame.lookY || 0)*dt);
    frame.lookX = frame.lookY = 0;
    if (!u) {
      if (p.dash && !frame.x && !frame.y) frame.x = -1;
      Object.assign(frame,cameraInput(d,frame.x,frame.y));
      if (guard && s.stamina > 0) s.stamina = clamp(s.stamina - 23*dt);
    }
  }
  if (p.action || busy || guard || p.dash) frame.action = frame.actionTap = frame.sprint = false;
  if (p.stun || p.fall) {
    frame.x = frame.y = 0;
    frame.guard = frame.dodge = frame.use = false;
  } else if (p.action || p.slow || (guard && !u)) {
    frame.x *= .52;
    frame.y *= .52;
  }
  return frame;
}

// The crosshair and the simulation share the same central ray. The shoulder
// view looks at its first contact, with clearance for the player's head.
export function arcadeCamera(s) {
  const view = s.session?.camera;
  const yaw = view?.yaw ?? s.duel.yaw, pitch = view?.pitch ?? s.duel.pitch;
  const x = Math.sin(yaw)*Math.cos(pitch), z = -Math.cos(yaw)*Math.cos(pitch), y = Math.sin(pitch);
  const eye = {x:s.player.x, y:1.605, z:s.player.z};
  const reach = isFirst(s) ? 0 : Math.max(2.45,3.05 / (view?.zoom || 1));
  const end = {x:eye.x+x*24, y:eye.y+y*24, z:eye.z+z*24};
  const center = sweep(s,eye,end,0,-1,stoneFlight(s.duel,s.duel?.player?.selected)) ?? end;
  const shoulder = Math.min(1,reach*.4);
  const back = {
    x:eye.x - reach*x + shoulder*Math.cos(yaw),
    y:Math.max(.5,eye.y - reach*y + .86*shoulder),
    z:eye.z - reach*z + shoulder*Math.sin(yaw)
  };
  // The renderer resolves occlusion once, after bob and camera offsets.
  return { eye, back, center, x, y, z, reach, yaw, pitch };
}

function objective(s, blocked) {
  const d = s.duel;
  const u = s.session;
  if (!blocked) {
    d.score++;
    d.chain++;
    d.bestChain = Math.max(d.bestChain,d.chain);
    d.chainTime = chainWindow;
    if (d.chain % 3 === 0) {
      s.boost = Math.min(15,s.boost + 2);
      s.events.push('encore');
    }
  }
  if (u) {
    u.tension = clamp(u.tension + 1.5);
    return;
  }
  // A second way to contest an occupied circle. The original timed calls
  // and all companion and final call/response requirements stay intact.
  const stop = s.chapter.stops[s.index];
  if (!s.clash.active || stop.kind === 'chant' || s.clash.broken || s.stagger) return;
  const share = (blocked ? .16 : .36) + Math.min(.12, s.contact.cohesion * .12);
  s.clash.started = s.clash.answered = true;
  s.clash.ground = Math.min(1,s.clash.ground + share * .38);
  s.progress = Math.min(stop.hold,s.progress + stop.hold * share);
  s.clash.call = .58;
}

// An arena edge can end a turn but has no drawable surface. Keep paint
// on the moving actor, on the pavement or flush with a practice panel.
// The panel lies behind the centre of the bubble at first contact.
/** @returns {PaintMark | undefined} */
function paintMark(duel, c, actor) {
  if (actor) return { x:actor.x, z:actor.z, facing:actor.duel.facing, life:2.35 };
  const r = kits.ink.radius + .001;
  const panel = duel.walls.find(w => c.material === w.material &&
    c.x >= w.minX-r && c.x <= w.maxX+r && c.z >= w.minZ-r && c.z <= w.maxZ+r);
  if (!panel && c.material === 'wall') return;
  const panelZ = panel ? (c.dz > 0 ? panel.minZ-.004 : panel.maxZ+.004) : undefined;
  return { x:0, z:0, facing:0, panelZ, life:panel || c.material === 'asphalt' ? 3.8 : .7 };
}

function stoneFlight(duel,kind) {
  return kind==='chalk' || (kind==='ink' && !!duel.pebbles);
}

// Transfer the actual seat IDs to the street grid exactly once. A
// stranded ATV stays solid and cannot silently acquire a new crew.
function dismount(s,action,c) {
  const k=s.session.field.supportKarts[c.quad];
  const burning=action.kind==='flare';
  if (!burning && !(c.rider!=null && (stoneFlight(s.duel,action.kind) || isClub(action.kind)))) return;
  const x=k.x-quadCentre;
  if (burning && !k.charred && !k.fire) k.fire=ignition({x,z:k.z,yaw:k.yaw},c);
  if (k.disabled) return;
  k.disabled=true;
  k.speed=k.aim=k.recoil=0;
  k.phase='disabled';
  k.round.active=false;
  k.targetId=null;
  for (let i=0;i<k.riders.length;i++) {
    const a=s.duel.actors[k.riders[i]];
    if (!a?.mounted) continue;
    a.mounted=a.inTransit=a.hidden=false;
    a.visible=true;
    a.x=x+(i ? -1.4 : 1.4);
    a.z=k.z-seats[i].z;
    a.duel.prevX=a.x;
    a.duel.prevZ=a.z;
    if (a.id===c.rider) c.target=a.id;
    else if (burning) {
      pressureOfficer(s,a,action,false);
      noteHeat(s,a);
    }
  }
}

function impact(s, action, c) {
  if (action.resolved) return;
  const d = s.duel;
  if(c.cityContact){
    c.cityContact();
    delete c.cityContact;
    return report(s,action,'hit',c);
  }
  if (c.quad!=null) dismount(s,action,c);
  const blocked = c.material === 'shield';
  const a = c.target === -1 ? s.player : d.actors[c.target];
  const target = c.target === -1 ? d.player : a?.duel;
  // A patient remains protected. An exposed helper takes one normal
  // contact before the owner of the shared grip detaches the pair.
  const helping=exposedHelper(a);
  if (a?.faction==='police' && unavailableOfficer(a) && (!helping || target.gripHit))
    return report(s,action,'hit',c,0,false);
  const canAffect = !target?.fall && !target?.withdraw && !target?.rejoin;
  if (s.session?.config?.career && action.author===-1 && isClub(action.kind) &&
      a?.faction==='police' && canAffect && !a.immune && !a.paired) {
    if (blocked && a.unit==='fnsh' && !a.shieldLost && !a.equipmentDropped && !target.shieldShock) {
      // Keep the panel under the wrists until the recoil ends. No second
      // hit or frame callback can advance a separate disposal clock.
      target.shieldShock=.22;
      target.stun=Math.max(target.stun,.25);
    } else if (!blocked && c.head) a.helmetBroken=true;
  }
  const pebble = d.pebbles && action.kind === 'ink';
  const kit = careerKits[pebble ? 'chalk' : action.kind];
  const marked = c.quad!=null || markStreet(s,action,c);
  function consequence(first=true) {
    if (pressureOfficer(s,a,action,blocked)) interrupt(s,a,a.duel);
    if (helping) {
      if (first && canAffect && !blocked && !a.immune && !action.targets.includes(c.target) &&
          (stoneFlight(d,action.kind) || action.kind==='flare' || action.kind==='nova' || isClub(action.kind)))
        target.gripHit={head:!!c.head,legHit:c.legHit ?? null};
      return;
    }
    // A depleted balance or health meter can also start a fall on an
    // ordinary body hit. Give it the same single kit and rescue as a KO.
    const collapse=(a?.unit==='fnsh' || s.session?.config?.career && a?.faction==='police') && target?.fall>0;
    const limb=(c.head || c.leg) && stoneFlight(d,action.kind);
    if (first && canAffect && !blocked && (collapse || limb)) {
      if (limb && careerKneeHit(s,c.legHit)) legInjury(s,a,c.legHit);
      else if (collapse || c.head) knockDown(s,a);
      else legInjury(s,a,c.legHit);
      if (unavailableOfficer(a)) interrupt(s,a,target);
    }
  }
  let points = 0;
  if (action.group) {
    // Each member has its own shot array. Share the same round latch as
    // groupContact, including a first shot that met a raised shield.
    const firstRound = a?.faction==='police' && !a.paired && action.round>target?.lastRound;
    groupContact(s,action,c,a);
    consequence(firstRound);
    report(s,action,blocked ? 'blocked' : target || marked ? 'hit' : 'miss',c,0,firstRound && canAffect);
    return;
  }
  // The volley shares its target list. Later sparks still have a contact
  // effect and sound but cannot restart or erase the first panel reaction.
  if (target && !(s.session?.mode==='free' && action.volley && action.targets.includes(c.target)))
    target.panelHit=blocked ? .24 : 0;
  // A volley can trace independent paths, but each character reacts
  // only once and the whole charge earns at most one district point.
  const power = action.kind === 'nova' || action.kind === 'flare';
  if (power) {
    if (target && !action.targets.includes(c.target)) {
      target.dx = c.dx;
      target.dz = c.dz;
      target.reaction = blocked ? .24 : .36;
      // A single light affects pace and resolve. Another distinct unblocked
      // contact during recovery can wear armour, then health. Keep one point
      // so a light alone never ends a run. Later sparks share action.targets.
      if (canAffect && c.material==='body' && s.tour?.care && s.session?.field) {
        const player=c.target===-1;
        const condition=player ? s.tour.care : a.condition;
        const patient=player ? s.session.field.player : a;
        if (!patient.immune && !condition?.grace && condition?.load>0) {
          const strength=action.kind==='flare' ? 12 : action.author===-1 ? 16 : 8;
          points=debit(target,Math.ceil(strength*condition.load),1);
        }
      }
      if (canAffect && !blocked && action.kind === 'nova' && !target.immunity) {
        target.balance = clamp(target.balance - (action.author===-1 ? kit.balance : 14));
        target.immunity = .72;
        target.stun = action.author===-1 ? .24 : .16;
        interrupt(s,a,target);
      }
      if (action.author === -1 && !action.volley?.scored && (!blocked || !action.volley)) {
        objective(s,blocked);
        if (action.volley) action.volley.scored = true;
      }
    }
    // A playable ring only exists on the ground. Attached bursts are scenery.
    if (action.kind === 'flare' && c.material === 'asphalt' && Math.abs(c.x)<=8.7) {
      if (d.zones.length >= (s.session?.mode==='free'?6:3)) d.zones.shift();
      d.zones.push({id:action.id,author:action.author,kind:'flare',x:c.x,y:.015,z:c.z,age:0,life:s.session?.mode === 'free' ? 5.5 : 3.2,radius:1.8});
    }
    consequence();
    report(s,action,blocked ? 'blocked' : (target || marked) ? 'hit' : 'miss',c,points,canAffect);
    return;
  }
  // Festival colour changes a vehicle's livery. Personal colour tags
  // affect Free Protest resolve but never remove health or armor.
  const painted = action.kind === 'bloom' && c.vehicle != null;
  if (painted) {
    const vehicle = s.trucks[c.vehicle];
    vehicle.colour = Math.min(3, (vehicle.colour || 0) + 1);
    d.score++;
  }
  if (target && action.kind !== 'bloom') {
    target.dx = c.dx;
    target.dz = c.dz;
    target.reaction = blocked ? .24 : .4;
    target.contactZone='';
    target.contactSide=0;
    if (blocked) {
      target.stamina = clamp(target.stamina - 9);
      if (!target.stamina) target.guard = 0;
      if (action.author === -1 && action.kind === 'pad' && ++target.panelTags >= 2) {
        target.panelTags = 0;
        target.panelRest = 2.2;
        target.guard = a.shield = 0;
        c.panelReset = true;
      }
    } else if (action.kind === 'pad' && action.author === -1) {
      // Keep the touch pose and objective credit without physical damage.
      target.reaction = .24;
    } else if (action.variant === 'mist') {
      if (c.target === -1) {
        pepperExposure(s);
        s.contact.distress = Math.max(.45, s.contact.distress);
      }
    } else if (!target.fall) {
      const power = kit.points + (action.kind === 'ink' && !pebble ? Math.round(5 * (action.charge ?? 0)) : 0);
      // Only the first unshielded upper contact from the swept collider
      // qualifies. Resolve armour once, before the existing rescue takes over.
      const upper = c.head && stoneFlight(d,action.kind) && canAffect && !a.immune && !a.paired;
      // Use the accepted surface and the actor's own facing. A shield
      // has already intercepted the sweep above. A side or leg contact
      // outside the padded vest must not also spend the vest's armour.
      if (s.session?.config?.career && a.faction==='police' && canAffect && !a.immune &&
          (stoneFlight(d,action.kind) || isClub(action.kind))) {
        const lateral=(c.x-a.x)*Math.cos(target.facing)+(c.z-a.z)*Math.sin(target.facing);
        const zone=c.head?'helmet':c.leg?'leg':c.rider==null && Math.abs(lateral)>.235?'arm':'vest';
        target.contactZone=zone;
        target.contactSide=c.legHit?.side ?? Math.sign(lateral);
      }
      if (target.contactZone==='arm' || target.contactZone==='leg') {
        points=Math.min(target.health,power);
        target.health-=points;
      } else points = debit(target,upper ? 3*power : power);
      target.balance = clamp(target.balance - kit.balance);
      target.morale = clamp(target.morale - 5);
      if (!target.immunity || !target.health) {
        target.stun = .24;
        target.immunity = 1.12;
        if (!target.balance || !target.health) {
          target.fall = 1.3;
          target.immunity = 2.12;
          target.balance = 75;
        }
        interrupt(s, a, target);
        target.guard = 0;
        a.vx += c.dx * 2.4;
        a.vz += c.dz * 2.4;
      }
    }
    if (action.author === -1) objective(s, blocked);
    if (c.target === -1 && !target.health && !s.session) {
      s.outcome = 'dispersed';
      s.events.push('lose');
    }
  }
  if (action.kind === 'bloom' && (c.material === 'asphalt' || c.material === 'body')) {
    if (d.zones.length >= (s.session?.mode==='free'?6:3)) d.zones.shift();
    d.zones.push({id:action.id,author:action.author,x:c.x,y:.015,z:c.z,age:0,life:3.2,radius:1.6,cosmetic:true});
  }
  if (action.kind === 'ink' && action.author === -1) {
    if (pebble) {
      // The neon bonus still requires contact. An invisible arena boundary
      // and unlinked tokens never trigger a bonus or a paint sound.
      if (action.combo >= 0 && c.material !== 'wall') paintContact(s, action.combo);
    } else {
      c.paint = paintMark(d, c, a);
      if (c.paint) paintContact(s, action.combo);
    }
  }
  consequence();
  report(s, action, blocked ? 'blocked' : target || painted || marked ? 'hit' : 'miss', c, points,canAffect);
}

// The district and Career share one sweep. Resolve only the nearer surface.
// Never leave callbacks in the effects, replay or saved district state.
function careerSweep(s,from,to,radius,action,split=false){
  const local=sweep(s,from,to,radius,action.author,split);
  if(action.author!==-1 || !s.duel.hostSweep)return local;
  return s.duel.hostSweep(from,to,local,action) ?? local;
}

function release(s, a, hand) {
  const d = s.duel;
  const actor = a.author < 0 ? s.player : d.actors[a.author];
  // Save the launch patch, not a live reference to a moving thrower.
  if (s.session?.config?.career && (a.author===-1 || actor.faction==='marcher'))
    a.attackOrigin={x:actor.x,z:actor.z};
  const radius = kits[a.kind].radius;
  const barrier = careerSweep(s,{x:actor.x,y:hand.y,z:actor.z},hand,radius,a,stoneFlight(d,a.kind));
  if (barrier) return impact(s,a,barrier);
  const center = a.point ?? arcadeCamera(s).center;
  const x = center.x-hand.x, y = center.y-hand.y, z = center.z-hand.z;
  const distance = Math.max(.001,Math.hypot(x,y,z));
  const flight = a.kind === 'nova' ? novaFlight(a.novaBeat ?? 0) : null;
  const speed = flight ? flight.speed : a.kind === 'ink' ? 23+11*a.charge : a.kind === 'bloom' ? 11 : 14;
  const time = distance/speed;
  const lift = flight ? flight.lift : a.kind === 'ink' ? 0 : a.kind === 'bloom' ? 6 : 3;
  // Clear sky has no contact surface. Finish that flight at the same
  // point the reticle sampled, preserving the entire sweep up to it.
  const life = a.novaBeat!=null && center.y>=novaSkyHeight ? time : 2.4;
  d.shots.push({ ...hand, action:a, kind:a.kind, age:0, life, resting:false,
    vx:x/time,vy:y/time+lift*time,vz:z/time,gravity:2*lift });
}

function fly(s, dt) {
  const list = s.duel.shots;
  for (let i=list.length-1; i>=0; i--) {
    const b = list[i];
    const span = b.action.novaBeat!=null ? Math.min(dt,b.life-b.age) : dt;
    b.age += span;
    const next = { x:b.x+b.vx*span, y:b.y+(b.vy-b.gravity*span/2)*span, z:b.z+b.vz*span };
    b.vy -= b.gravity*span;
    const c = b.resting ? sweep(s,b,next,kits[b.kind].radius,null,stoneFlight(s.duel,b.kind)) :
      careerSweep(s,b,next,kits[b.kind].radius,b.action,stoneFlight(s.duel,b.kind));
    if (c && !b.resting) {
      impact(s,b.action,c);
      // Chalk becomes a harmless tumbling prop after the first contact.
      // It can briefly glance off a solid prop, but cannot tag again.
      const chip = b.kind === 'chalk' || (s.duel.pebbles && b.kind === 'ink');
      if (chip && ['wall','metal','shield'].includes(c.material)) {
        const { nx, nz } = c;
        const normal = b.vx*nx + b.vz*nz;
        Object.assign(b,{x:c.x-.012*nx, y:c.y, z:c.z-.012*nz, resting:true,
          vx:.26*(b.vx-2*normal*nx), vz:.26*(b.vz-2*normal*nz), vy:1.05, life:b.age+.5});
        continue;
      }
      if (chip && c.material === 'asphalt') {
        Object.assign(b,{x:c.x,y:c.y+.002,z:c.z,vx:b.vx*.2,vz:b.vz*.2,vy:1.3,resting:true,life:b.age+.44});
        continue;
      }
    }
    if (c || b.age >= b.life) {
      if (!b.action.resolved) {
        if (b.action.novaBeat!=null && next.y>=novaSkyHeight) {
          const speed=Math.hypot(b.vx,b.vz) || 1;
          report(s,b.action,'miss',{...next,dx:b.vx/speed,dz:b.vz/speed,airburst:true,material:'',target:null});
        } else report(s,b.action,'miss',{...next,dx:0,dz:0,material:'',target:null});
      }
      list.splice(i,1);
    } else Object.assign(b,next);
  }
}

// The custody sequence freezes input and the regular simulation. Allow
// previously released shots to finish their own swept flight, without
// starting new actions or advancing AI, objective timers or animations.
export function advanceEscortShots(s,dt) {
  if (s.paused || !(dt>0) || s.outcome!=='arrested' || !s.player.custodyPose) return;
  const d=s.duel;
  ageEffects(d,dt);
  ageZones(s,dt);
  if (!d.shots.length && !d.zones.length) return;
  fly(s,dt);
  for (const actor of d.actors) if (actor.custodyPose?.role==='escort')
    affect(d,s,actor,actor.duel,dt);
}

function animate(s, actor, p, dt) {
  const a = p.action;
  if (!a) return;
  if (a.batonTarget!=null) return advanceDispersalBaton(s,actor,dt,report,interrupt);
  const kit = careerKits[a.kind];
  const hold = a.author === -1 && a.kind === 'ink' && s.duel.held && !a.spent;
  if (hold) a.charge = Math.min(1, a.charge + dt / .85);
  advanceGesture(a,s.duel.held,dt);
  if (a.age < a.wind || hold) {
    a.age = Math.min(a.wind, a.age);
    return;
  }
  if (!a.spent) {
    if (p.stamina < kit.cost || (a.kind !== 'pad' && !isClub(a.kind) && (p.ammo[a.kind] <= 0 || s.duel.shots.length >= (a.group ? 24 : 32)))) {
      interrupt(s,actor,p);
      return;
    }
    a.spent = true;
    if (a.lead) answer(s,actor,a,start);
    else if (!isClub(a.kind) && a.author===-1 && s.session?.mode==='free') invite(s,actor,a,arcadeCamera(s),start);
    else if (a.kind==='pad' && !a.group && actor.faction==='marcher' && !s.duel.chorus.last)
      invite(s,actor,a,null,start);
    p.stamina -= kit.cost;
    const hand = gripPoint(actor,{...p,action:{...a,age:a.wind}});
    if (a.kind === 'pad' || isClub(a.kind)) {
      a.hand = hand;
      const early = careerSweep(s,{x:actor.x,y:hand.y,z:actor.z},hand,.12,a);
      if (early) impact(s,a,early);
    } else {
      p.ammo[a.kind]--;
      if (a.kind === 'ink' && a.author === -1) {
        a.combo = s.neon.linkedAt;
        s.neon.linkedAt = -1;
      }
      if (a.kind !== 'nova') release(s,a,hand);
    }
  }
  const phase = a.age-a.wind;
  a.phase = phase < a.active ? 'active' : phase < a.active+a.follow ? 'follow' : 'recover';
  if (a.kind === 'nova' && a.phase === 'active' && a.pulses < (a.group ? chorusPulses : novaPulses) &&
      phase >= a.pulses * (a.group ? chorusInterval : pulseInterval) && s.duel.shots.length < (a.group ? 24 : 32)) {
    // One fixed step is shorter than the interval. Each child samples
    // the current view and hand at its own beat, even inside a long frame.
    const index = a.pulses++;
    const pulse = { ...a, id:index ? ++s.duel.serial : a.id, time:s.elapsed, novaBeat:a.group ? undefined : index };
    if (!a.group) s.events.push('novaPulse');
    release(s,pulse,gripPoint(actor,p));
  }
  if(isClub(a.kind) && !a.resolved){
    const hand=gripPoint(actor,p);
    const end=staffTip(hand,p);
    const contact=phase<a.active && careerSweep(s,hand,end,kit.radius,a,true);
    if(contact)impact(s,a,contact);
    else if(phase>=a.active)report(s,a,'miss',{...end,target:null,dx:0,dz:0,material:''});
  }
  if (a.kind === 'pad' && !a.resolved) {
    const hand = gripPoint(actor,p);
    const touch = careerSweep(s,a.hand,hand,kit.radius,a);
    if (touch) impact(s,a,touch);
    else if (phase >= a.active) report(s,a,'miss',{...hand,target:null,dx:0,dz:0,material:''});
    a.hand = hand;
  }
  if (phase >= a.active+a.follow+a.recovery) p.action = null;
}

function recover(p,dt) {
  p.panelHit = approach(p.panelHit,dt);
  p.novaBrace = approach(p.novaBrace,dt);
  p.yieldTime = approach(p.yieldTime,dt);
  p.panelRest = approach(p.panelRest,dt);
  p.stun = approach(p.stun,dt);
  p.fall = approach(p.fall,dt);
  p.immunity = approach(p.immunity,dt);
  p.reaction = approach(p.reaction,dt);
  if (!p.reaction) p.contactSpan = 0;
  p.rest = approach(p.rest,dt);
  p.dash = approach(p.dash,dt);
  p.cooldown = approach(p.cooldown,dt);
  p.slow = 0;
  if (!p.reaction) p.balance = clamp(p.balance + dt*6);
  if (!p.health && !p.fall) p.health = 65;
}

function constrain(d, actor) {
  for (const w of d.walls) {
    if (actor.x > w.minX-.32 && actor.x < w.maxX+.32 && actor.z > w.minZ-.32 && actor.z < w.maxZ+.32) {
      actor.z = actor.z < (w.minZ+w.maxZ)/2 ? w.minZ-.32 : w.maxZ+.32;
      actor.vz = 0;
    }
  }
}

function affect(d,s,a,p,dt) {
  // A patient and both escorts have a shared, solved foot path. A ground
  // effect must not apply a separate sidestep or queue a burn after care.
  if (a.boarding || a.faction==='police' && unavailableOfficer(a)) {
    p.prevX=a.x;
    p.prevZ=a.z;
    p.surge=undefined;
    if (a.custodyPose?.role==='escort' && exposedHelper(a) && !a.immune && !p.gripHit) {
      for (const zone of d.zones) {
        if (flareDistanceSq(s,a,zone)===Infinity) continue;
        if (pressureOfficer(s,a,{id:zone.id,kind:'flare',author:-1},false))
          p.gripHit={head:false,legHit:null};
        break;
      }
    }
    return;
  }
  if (d.zones.length || p.surge) {
    const previous=p.surge;
    applySurgeZone(s,a,p,dt);
    // One movement reaction per exposure. Only distinct fires can add
    // heat to an officer, including a later ring in the same footprint.
    if (p.surge && p.surge!==previous) {
      noteHeat(s,a);
    }
    if (p.surge?.fires) {
      for (const id of p.surge.fires) {
        if (pressureOfficer(s,a,{id,kind:'flare',author:-1},false)) interrupt(s,a,p);
      }
      p.surge.fires.length=0;
    }
  }
  for (const z of d.zones) {
    if (z.kind === 'flare' || z.cosmetic || z.age >= z.life || (a.x-z.x)**2+(a.z-z.z)**2 > z.radius*z.radius ||
        Math.abs((a.level || 0) - z.y) > .3 || !clearPath(s,{x:z.x,y:.25,z:z.z},{x:a.x,y:.25,z:a.z})) continue;
    p.slow = .1;
    p.stamina = clamp(p.stamina - 22*dt);
    p.balance = clamp(p.balance - 9*dt);
    if (p.stamina < 8 && p.action?.phase === 'wind') interrupt(s,a,p);
    break; // The cost of overlapping fields is capped at one field.
  }
  p.prevX = a.x;
  p.prevZ = a.z;
}

// Deterministic sandbox practice uses one of the actual cast members. The
// participant can still react, tire, fall and recover in the marked lane.
function practice(s) {
  const d = s.duel;
  const other = d.actors[d.partner];
  other.x = .07*Math.sin(1.5*s.elapsed);
  other.z = -(1.38 + .04*Math.cos(1.6*s.elapsed));
  other.vx = other.vz = 0;
  const p = other.duel;
  p.facing = Math.PI;
  other.yaw = -p.facing;
  // The blocking drill needs repeatable feedback even when a player
  // spends several seconds choosing an item. Restore between attempts.
  if (d.practice === 'guard' && !p.reaction) p.stamina = 100;
  p.guard = d.practice === 'guard' && !p.fall && !p.stun && p.stamina > 8 ? 1 : 0;
  other.shield = p.guard;
}

function ageZones(s,dt) {
  const d=s.duel;
  if (d.zones.length) followBursts(d,s.trucks);
  for (let i=d.zones.length-1;i>=0;i--) {
    if ((d.zones[i].age += dt) >= d.zones[i].life) d.zones.splice(i,1);
  }
}

function ageEffects(d,dt) {
  for (let i=d.effects.length-1;i>=0;i--) {
    const e = d.effects[i];
    if ((e.age += dt) >= (e.paint?.life ?? .7)) d.effects.splice(i,1);
  }
}

function resetArcade(s) {
  const d = s.duel;
  cancelArcade(s);
  d.player.action = null;
  for (const a of d.actors) a.duel.action = null;
  if (!(s.outcome==='arrested' && s.player.custodyPose)) d.shots.length = d.zones.length = 0;
  d.effects.length = 0;
}

export function finishArcade(s,dt) {
  const d = s.duel, p = d.player, u = s.session;
  if (s.outcome || s.contact.surrenderTime) return resetArcade(s);
  if (s.paused || !(dt>0)) return;
  if (u?.crowd.metrics.pushed && !d.practice) {
    d.engaged = true;
    signalLine(s,d.actors[u.crowd.metrics.pushedId]);
  }
  if (!d.engaged && !p.selected && d.partner < 0 && !p.action && !p.dash) return stepObservedBatons(s,dt,true);
  ageEffects(d,dt);
  ageZones(s,dt);
  const observer = u && (u.camera.kind === 'spectator' || u.camera.kind === 'overview');
  recover(p,dt);
  p.facing = u?.camera.yaw ?? d.yaw;
  p.pitch = u?.camera.pitch ?? d.pitch;
  p.armor = s.armor;
  p.stamina = s.stamina;
  p.morale = s.resolve;
  if (u) {
    p.dash = u.dash;
    if (p.selected && !observer) u.playerYaw = -p.facing;
  }
  const busy = p.stun || p.fall || s.stagger || s.slip.age >= 0 && s.slip.age < 1.1;
  if (busy || p.dash) interrupt(s,s.player,p);
  const guard = !observer && !busy && !p.action && !p.dash && p.stamina > 5 && (u ? u.guard : d.defending);
  p.guard = guard ? Math.min(1, p.guard+dt*6) : 0;
  const scale = u ? 1 : 100;
  for (const a of d.actors) {
    const v = a.duel;
    recover(v,dt);
    if (v.shieldShock>0) {
      v.shieldShock=approach(v.shieldShock,dt);
      if (!v.shieldShock && !a.equipmentDropped && !a.shieldLost) {
        loseShield(s,a);
        withdrawToVan(s,a);
      }
    }
    if (v.withdraw || v.rejoin) recoverOfficer(a,dt);
    v.stamina = a.stamina*scale;
    v.morale = a.morale*scale;
    if (u) v.balance = a.balance;
    const unavailable = unavailableOfficer(a);
    if (v.action?.group && (a.dispersing || a.paired || a.distress || a.starBreak || a.slipping || a.hidden ||
        unavailable || cancelNovaReply(s,a)))
      interrupt(s,a,v);
    if (unavailable || a.retreating || a.relocating || a.helper || a.injury || a.eyeSting || v.withdraw || v.stun || v.fall || v.reach || a.held || a.visible === false || a.state === 'stumble' || a.state === 'recover')
      interrupt(s,a,v);
    if (unavailable) {
      v.action = null;
      v.guard = a.shield = v.reach = 0;
    }
    if (!v.action) v.facing = -a.yaw;
    if (!v.brain) v.guard = a.shield || 0;
    if (!a.boarding) constrain(d,a);
  }
  constrain(d,s.player);
  thinkArcade(s,dt,(actor) => {
    const v = actor.duel;
    if (!start(s,v,actor.id,'pad')) return false;
    v.facing = v.brain.heading;
    actor.yaw = -v.facing;
    return true;
  });
  if (d.partner >= 0) practice(s);
  else if (u?.mode==='free') {
    stepWard(s,dt);
    reprise(s,start);
  }
  for (const a of d.actors) {
    if (a.shieldLost || a.duel.panelRest > 0) a.duel.guard = a.shield = 0;
    else if (a.duel.shieldShock>0 && !a.equipmentDropped) a.duel.guard=a.shield=1;
  }
  fly(s,dt);
  if (!observer || p.action?.spent) animate(s,s.player,p,dt);
  for (const a of d.actors) {
    // An invitation can be issued by any actor mid-tick. Wait until
    // the next tick for all responders, independent of their array index.
    if (a.duel.action && (!a.duel.action.group || a.duel.action.time<s.elapsed))
      animate(s,a,a.duel,dt);
  }
  affect(d,s,s.player,p,dt);
  s.armor = p.armor;
  s.stamina = p.stamina;
  for (const a of d.actors) {
    const v = a.duel;
    if (a.visible !== false && !a.held) affect(d,s,a,v,dt);
    v.panelDown = !a.shieldLost && a.faction === 'police' && !unavailableOfficer(a) && (d.partner === a.id || d.engaged) && v.guard <= .2;
    a.stamina = clamp(v.stamina - (v.guard ? dt*8 : 0))/scale;
    a.morale = v.morale/scale;
    if (u) a.balance = v.balance;
  }
  if (s.outcome) resetArcade(s);
}
