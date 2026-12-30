import { guideMotion, ringRadius, stopGuide } from './rallyGuide.mjs';
import { stepSupportKart, keepBySupportKarts } from './supportKart.mjs';
import { stepRescues } from './fieldRescue.mjs';
import { createField, stepField } from './fieldTeams.mjs';
import { stepEquipment } from './equipmentDrops.mjs';
import { clearPath } from './arcadePhysics.mjs';
import { noteCollision } from './recovery.mjs';
import { keepByVan } from './newsroom.mjs';
import { createCrowd, crowdCount, stepCrowd } from './crowdSim.mjs';
import { districts } from './cityWalk.mjs';
import { startCamera, stepCamera } from './sessionCamera.mjs';
import { direct, startDirector } from './director.mjs';
import { createInteraction, stepInteraction } from './interaction.mjs';
import { keepInLane } from './streetLayout.mjs';
import { hasRails, slideRails } from './railCollision.mjs';
import { hasBonus, staggerFactor } from './gear.mjs';
import { stepStarMist } from './starMist.mjs';
import { contactResponse } from './playerResponse.mjs';
import { toptaniIndex, toptaniFocus } from './toptani.mjs';

/** @typedef {{mode:'free'|'sandbox', count:number, seed:number, tension:number, hour:'day'|'dusk'|'night', weather:'clear'|'rain'|'fog', district?:number, career?:boolean, pyramidStart?:boolean, practice?:'contact'|'guard'|'panel'}} SessionConfig */

export const modes = {
  free: 'Free Protest'
};

export const crowdSizes = Object.freeze([30, 60, 100]);

/** @param {SessionConfig['mode']} mode
 *  @returns {SessionConfig} */
export function preset(mode) {
  const sandbox = mode === 'sandbox';
  return { mode: sandbox ? 'sandbox' : 'free', seed: 2027, count: sandbox ? 60 : 30,
    hour: sandbox ? 'dusk' : 'day', weather: 'clear', tension: 48 };
}

const bound = n => Math.max(0, Math.min(100, n));

// Only restore fields still supported by the game. Older runs may contain a
// retired role or a crowd size no longer offered by the setup screen.
/** @param {Partial<Omit<SessionConfig,'mode'>> & {mode?:string}} config
 *  @returns {SessionConfig} */
export function normalizeConfig(config = {}) {
  const result = preset(config.mode === 'sandbox' ? 'sandbox' : 'free');
  if (Number.isFinite(config.count)) {
    const count = crowdCount(config.count);
    result.count = crowdSizes.reduce((a, b) => Math.abs(b - count) < Math.abs(a - count) ? b : a);
  }
  if (Number.isFinite(config.seed)) result.seed = config.seed >>> 0;
  if (Number.isFinite(config.tension)) result.tension = bound(config.tension);
  if (config.hour === 'day' || config.hour === 'dusk' || config.hour === 'night') result.hour = config.hour;
  if (config.weather === 'rain' || config.weather === 'fog') result.weather = config.weather;
  if (Number.isInteger(config.district) && districts[config.district]) result.district = config.district;
  if (result.mode === 'free' && config.career === true) result.career = true;
  if (result.career && result.district===1 && config.pyramidStart===true) result.pyramidStart=true;
  const practice = config.practice;
  if (result.mode === 'sandbox' && (practice === 'contact' || practice === 'guard' || practice === 'panel')) {
    result.practice = practice;
  }
  return result;
}

/** @param {SessionConfig} config */
export function startSession(config) {
  config = normalizeConfig(config);
  const { mode, seed, count, weather, hour, tension } = config;
  const crowd = createCrowd(count, seed, tension, config.district ?? 0, mode === 'free', config.career, config.pyramidStart);
  return {
    mode, config, hour, weather, tension,
    pyramidOpening: /** @type {{phase:'line'|'disperse'|'districts',age:number,started:boolean}|undefined} */ (undefined),
    camera: startCamera(), director: startDirector(seed), crowd,
    field: mode==='free' ? createField(crowd) : null,
    item: createInteraction(), guide: null, arrival: 0, calling: false, action: false, guard: false, playerYaw: 0,
    inCustody:false, escortAngle:0, escortBlend:0,
    push: false, pushTime: 0, dash: 0, cooldown: 0, dashX: 0, dashY: 0, impact: 0, recovering: false,
    exhausted:false, target: { x: 0, z: -8 }, near: false, progress: 0, rounds: 0, relief: 0
  };
}

// The camera and simulation use opposite yaw conventions. Pass the angle of
// the view to the hints, and the angle of the actor to the held ball.
export function propFrame(s) {
  const u = s.session;
  return { player: s.player, first: u.camera.kind === 'first', yaw: -u.playerYaw, cameraYaw: u.camera.yaw, trucks: s.trucks,
    agents: u.crowd.agents, stage: s.stage };
}

export function sessionMove(s, input, dt) {
  const u = s.session;
  const motion = stepCamera(u.camera, s.player, input, dt);
  guideMotion(s, input, motion, dt);
  if (u.field?.player.rescue) return { x:0, y:0, sprint:false };
  const active = u.camera.kind !== 'spectator' && s.stagger <= 0 && !u.recovering;
  const magnitude = Math.hypot(motion.x, motion.y);
  u.cooldown = Math.max(0, u.cooldown - dt);
  if (input.dodge && active && s.stamina >= 18 && !u.cooldown) {
    u.dash = .24;
    u.cooldown = 1.1;
    s.stamina -= 18;
    u.dashX = magnitude > .15 ? motion.x / magnitude : -Math.cos(u.camera.yaw);
    u.dashY = magnitude > .15 ? motion.y / magnitude : Math.sin(u.camera.yaw);
  }
  if (!active) u.dash = 0;
  u.dash = Math.max(0, u.dash - dt);
  if (u.dash > 0) {
    motion.x = u.dashX;
    motion.y = u.dashY;
  }
  if (s.stamina < 1) u.recovering = true;
  if (s.stamina > 22) u.recovering = false;
  u.guard = !!(active && input.guard && !u.dash);
  const wasActive = u.action;
  // A tap can sustain one call, never a shove or a second call. A held
  // button still works on approach. Use the last displayed circle on the
  // initial edge and recheck the position after movement below.
  const free = u.mode === 'free' && (u.config.career || !s.tour?.contest?.zones[s.tour.district].owner);
  const canCall = free && active && u.near && !u.guard && !u.dash &&
    u.camera.kind !== 'overview' && !s.contact.risk && !s.duel.player.action &&
    !s.art && !input.use && !input.art && !input.neon && !input.cheer &&
    s.cheer.age < 0 && u.item.phase !== 'passing';
  const stop = u.calling && input.actionTap;
  if (!canCall || stop) u.calling = false;
  else if (input.actionTap && !u.crowd.metrics.touching) u.calling = true;
  u.pushTime = Math.max(0, u.pushTime - dt);
  u.push = active && !stop && !u.calling && !!input.action && !wasActive && !u.guard && !u.dash && !u.pushTime && s.stamina >= 12;
  u.action = !!(active && !stop && (u.calling || input.action) && !u.guard && !u.dash);
  if (u.action && !wasActive) s.events.push('rally');
  s.chanting = u.action && !u.pushTime;
  if (magnitude > .12 && !u.guard && !u.action && u.camera.kind !== 'first') {
    u.playerYaw = Math.atan2(-motion.x, motion.y);
  } else if (u.camera.kind !== 'spectator') u.playerYaw = -u.camera.yaw;
  const rate = u.guard ? .47 : u.action ? .72 : 1;
  // Toptani now opens farther along the road. Jog the long first stretch
  // of an assisted approach, leaving stamina for the call at the corner.
  const approach = u.guide && u.config.district===toptaniIndex && s.stamina>22 &&
    Math.hypot(s.player.x-u.target.x,s.player.z-u.target.z)>20;
  return { x: motion.x * rate, y: motion.y * rate, sprint: !!(input.sprint || approach) && !u.guard && !u.action };
}

function advanceObjective(s, u, dt) {
  // The halo follows the live meeting point, rather than a chapter stop.
  // Give the player a moment to respond after the guided walk. Keep the
  // street marker, input radius and scoring target at the same position.
  u.arrival = u.calling || u.guard || u.dash || s.stagger || s.contact.risk ?
    0 : Math.max(0, u.arrival - dt);
  if (!u.calling && !u.arrival) {
    u.target.x = u.director.focus.x + [-1.5, 2.6, 0][u.rounds % 3];
    u.target.z = u.director.focus.z + 2.4;
  }
  u.near = Math.hypot(s.player.x - u.target.x, s.player.z - u.target.z) <= ringRadius;
  if (u.near && u.guide) {
    stopGuide(u);
    u.arrival = 2.5;
  } else if (!u.near) u.arrival = 0;
  const metrics = u.crowd.metrics;
  if (u.calling && (!u.near || s.stagger || s.contact.risk || !u.action || s.stamina < 1)) {
    u.calling = u.action = s.chanting = false;
  }
  const leading = u.action && u.near && !s.stagger && !s.contact.risk && u.camera.kind !== 'overview';
  const tone = u.director.event;
  const load = Math.min(3, metrics.contacts * 12 / u.config.count);
  const change = tone === 'clash' ? 4 : tone === 'calm' || tone === 'disperse' ? -4 : .45;
  u.tension = bound(u.tension + dt * (change + load + (metrics.tension - u.tension) * .08
    - (leading ? 3 : u.guard ? .6 : 0)));
  if (leading) u.progress += dt * (1 + Math.min(metrics.nearby, 4) * .12) / 3;
  if (u.progress >= 1) {
    if (u.calling) u.calling = u.action = s.chanting = false;
    u.progress = 0;
    u.rounds++;
    s.resolve = bound(s.resolve + 14);
    u.tension = bound(u.tension - 5);
    s.events.push('objective');
    // Each successful call moves the gathering along the avenue.
    u.director.target.z = u.mode==='free' && u.config.district===toptaniIndex
      ? (u.director.focus.z<toptaniFocus+1.7 ? -40 : toptaniFocus)
      : u.target.z < -46 ? -10 : u.target.z - 14;
    u.director.age = 0;
  }
}

export function stepSession(s, input, dt, effects, streetMotor = false) {
  const u = s.session;
  const { camera, director: d } = u;
  const spectator = camera.kind === 'spectator';
  const frame = propFrame(s);
  const chorus=s.duel.chorus;
  if (s.elapsed>chorus.hold) chorus.ground=Math.max(0,chorus.ground-dt*.52);
  stepField(s,dt,effects);
  stepSupportKart(s,dt);
  stepRescues(s,dt);
  const {x,z}=s.player;
  stepCrowd(u.crowd, {
    ground:chorus.ground,
    player: s.player, push: u.push, action: u.action, guard: u.guard,
    playerFacing: u.camera.yaw, blockers: s,
    stage: s.stage, trucks: s.trucks, hazards: s.hazards, effects,
    focus: d.focus, event: d.event, tension: u.tension, time: s.elapsed,
    camera: spectator ? camera : s.player
  }, dt);
  if (!streetMotor) keepInLane(s.player, s.stage, s.trucks);
  if (u.field) {
    if (!streetMotor) keepByVan(s.player);
    keepBySupportKarts(s.player,u.field);
  }
  if (!streetMotor) s.player.z = Math.max(-72, Math.min(3, s.player.z));
  if (hasRails(s)) slideRails(s.player,x,z);
  if (u.field) stepEquipment(s,dt,clearPath);
  const cue = stepInteraction(u.item, frame, !!input.use && !spectator && !s.stagger, dt);
  if (cue) s.events.push(cue);
  if (u.item.score > u.relief) {
    u.relief = u.item.score;
    s.resolve = bound(s.resolve + 15);
    u.tension = bound(u.tension - 12);
    s.notice = 'Delivery  ·  +15 resolve';
    s.noticeTime = 2;
  }
  if (u.crowd.metrics.pushed) {
    u.pushTime = .58;
    s.stamina = Math.max(0, s.stamina - 12);
    u.tension = bound(u.tension + 2);
    s.events.push('clashCall');
  }
  const pressure = u.crowd.metrics.pressure;
  u.impact = Math.max(0, u.impact - dt);
  if (!u.field?.player.rescue && pressure > .65 && (!u.guard || u.crowd.metrics.unbraced) && !u.dash && !u.impact) {
    u.impact = 1.5;
    if (s.slip.age < 0) contactResponse(s.feedback, u.crowd.metrics.pressureX, u.crowd.metrics.pressureZ);
    const absorbed = Math.min(s.armor, 5);
    s.armor -= absorbed;
    // Only an actual collision can reduce health. Ambient pressure and
    // successive overlap frames still use the ordinary resolve response.
    const collision=u.crowd.metrics.collision;
    if (collision>2.5 && s.tour?.contest && s.slip.age<0 && !s.duel.player.fall && !s.duel.player.stun) {
      const loss=Math.round((collision-2.5)*(5-absorbed));
      s.duel.player.health=Math.max(0,s.duel.player.health-loss);
      if (loss>0 && !u.field?.player.immune) noteCollision(s.tour.care);
    }
    // A second contact cannot shorten recovery from a simultaneous slip.
    const duration = .24 * (hasBonus(s.equipped, 'helmet') ? staggerFactor : 1);
    s.stagger = Math.max(s.stagger, duration);
    s.resolve = bound(s.resolve - (5 - absorbed));
    s.events.push('hit');
  }
  if (u.action || u.guard) s.stamina = bound(s.stamina - (u.guard ? 21 : 19) * dt);
  u.exhausted=s.resolve<=0;
  if (!u.exhausted && pressure < .1 && !s.stagger) s.resolve = bound(s.resolve + 1.8 * dt);
  if (u.exhausted) {
    s.resolve = 50;
    s.stagger = 1.3;
    u.action = false;
    s.notice = 'Regroup';
    s.noticeTime = 1.5;
  }
  advanceObjective(s, u, dt);
  if (direct(u, input.event, dt)) {
    const surge = d.event === 'clash';
    s.events.push(surge ? 'clashCounter' : d.event === 'chant' ? 'cheer' : 'clashBeat');
    if (surge && s.patrolAge < 0) {
      s.patrolAge = 0;
      s.events.push('crackle');
    }
    if ((d.event === 'rain' || surge) && !s.hazards.length) s.nextEffect = s.elapsed;
  }
  if (s.patrolAge >= 0) s.patrolAge += dt;
  stepStarMist(s, dt);
}
