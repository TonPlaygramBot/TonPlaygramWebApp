import { createCrowd, stepCrowd } from './crowdSim.mjs';
import { startCamera, stepCamera } from './sessionCamera.mjs';
import { direct, startDirector } from './director.mjs';
import { createInteraction, stepInteraction } from './interaction.mjs';
import { keepInLane } from './streetLayout.mjs';
import { hasBonus, staggerFactor } from './gear.mjs';
import { stepStarMist } from './starMist.mjs';

/** @typedef {{mode:'free'|'police'|'sandbox', count:number, police:boolean, seed:number, tension:number, hour:'day'|'dusk'|'night', weather:'clear'|'rain'|'fog', district?:number, practice?:'contact'|'guard'|'panel'}} SessionConfig */

export const modes = {
  story: 'Story', free: 'Free Protest', police: 'Police', sandbox: 'Riot Sandbox'
};

/** @param {SessionConfig['mode']} mode
 *  @returns {SessionConfig} */
export function preset(mode) {
  return { mode, seed: 2027, count: mode === 'free' ? 30 : 60, police: mode === 'police',
    hour: mode === 'free' ? 'day' : 'dusk', weather: 'clear', tension: mode === 'police' ? 68 : 48 };
}

const bound = n => Math.max(0, Math.min(100, n));

/** @param {SessionConfig} config */
export function startSession(config) {
  const { mode, seed, police, count, weather, hour, tension } = config;
  return {
    mode, config: { ...config }, police, hour, weather, tension,
    camera: startCamera(police), director: startDirector(seed), crowd: createCrowd(count, seed, tension),
    item: createInteraction(police), action: false, guard: false, playerYaw: police ? Math.PI : 0,
    push: false, pushTime: 0, dash: 0, cooldown: 0, dashX: 0, dashY: 0, impact: 0, recovering: false,
    escort: { id: -1, x: 0, z: 0, length: 0, moving: false },
    target: { x: 0, z: police ? -12 : -8 }, near: false, progress: 0, rounds: 0, strain: 0, relief: 0
  };
}

// The camera and simulation use opposite yaw conventions. Pass the angle of
// the view to the hints, and the angle of the actor to the held ball.
export function propFrame(s) {
  const u = s.session;
  return { player: s.player, police: u.police, first: u.camera.kind === 'first', yaw: -u.playerYaw, cameraYaw: u.camera.yaw, trucks: s.trucks,
    agents: u.crowd.agents, stage: s.stage };
}

export function sessionMove(s, input, dt) {
  const u = s.session;
  const motion = stepCamera(u.camera, s.player, input, dt);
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
  u.pushTime = Math.max(0, u.pushTime - dt);
  u.push = !u.police && active && input.action && !wasActive && !u.guard && !u.dash && !u.pushTime && s.stamina >= 12;
  u.action = !!(active && input.action && !u.guard && !u.dash);
  if (u.action && !wasActive) s.events.push(u.police ? 'clashBeat' : 'rally');
  s.chanting = u.action && !u.police && !u.pushTime;
  if (magnitude > .12 && !u.guard && !u.action && u.camera.kind !== 'first') {
    u.playerYaw = Math.atan2(-motion.x, motion.y);
  } else if (u.camera.kind !== 'spectator') u.playerYaw = -u.camera.yaw;
  const rate = u.guard ? .47 : u.action ? .72 : 1;
  return { x: motion.x * rate, y: motion.y * rate, sprint: input.sprint && !u.guard && !u.action };
}

function finish(s, outcome) {
  s.outcome = outcome;
  s.events.push(outcome === 'win' ? 'win' : 'lose');
}

// Select a real marcher on the edge of the gathering. The escort leg is
// measured in space so waiting in the first circle can never finish the shift.
function startEscort(s, u) {
  const side = u.director.focus.x >= 0 ? 1 : -1;
  const aimZ = u.director.focus.z + 1;
  let best = Infinity;
  for (const a of u.crowd.agents) {
    if (a.faction !== 'marcher') continue;
    const distance = Math.hypot(a.x - side * 6, a.z - aimZ);
    if (distance >= best) continue;
    best = distance;
    u.escort.id = a.id;
  }
  const volunteer = u.crowd.agents[u.escort.id];
  const escort = u.escort;
  escort.x = side * 5.35;
  escort.z = volunteer.z + (volunteer.z < -52 ? 13 : -13);
  escort.length = Math.hypot(volunteer.x - escort.x, volunteer.z - escort.z);
  volunteer.distress = .6;
  s.notice = 'Reach the marcher · Hold Guard';
  s.noticeTime = 2.5;
}

function advanceObjective(s, u, dt) {
  // The halo follows the live meeting point, rather than a chapter stop.
  u.target.x = u.director.focus.x + [-1.5, 2.6, 0][u.rounds % 3];
  u.target.z = u.director.focus.z + (u.police ? -1.8 : 2.4);
  const escort = u.escort;
  const walker = u.crowd.agents[escort.id];
  if (walker) {
    u.target.x = walker.x;
    u.target.z = walker.z;
  }
  u.near = Math.hypot(s.player.x - u.target.x, s.player.z - u.target.z) <= 3.1;
  const metrics = u.crowd.metrics;
  const leading = (walker ? u.guard : u.action) && u.near;
  const tone = u.director.event;
  const load = Math.min(3, metrics.contacts * 12 / u.config.count);
  const change = tone === 'clash' ? 4 : tone === 'calm' || tone === 'disperse' ? -4 : .45;
  u.tension = bound(u.tension + dt * (change + load + (metrics.tension - u.tension) * .08
    - (leading ? (walker ? 1.2 : u.police ? 4.1 : 3) : u.guard ? .6 : 0)));
  if (walker) {
    const distance = Math.hypot(walker.x - escort.x, walker.z - escort.z);
    u.progress = Math.max(0, Math.min(.98, 1 - distance / escort.length));
    if (leading && distance <= 1.55) {
      walker.morale = walker.resolve = 100;
      escort.id = -1;
      escort.moving = false;
      u.progress = 1;
      s.notice = 'Marcher safe · Regroup';
      s.noticeTime = 2.5;
    }
  } else if (leading) u.progress += dt * (1 + Math.min(metrics.nearby, 4) * .12) / (u.police ? 6 : 3);
  if (u.progress >= 1) {
    u.progress = 0;
    u.rounds++;
    s.resolve = bound(s.resolve + 14);
    u.tension = bound(u.tension - 5);
    if (u.mode === 'police' && u.rounds === 1) startEscort(s, u);
    s.events.push('objective');
    // Each successful call moves the gathering along the avenue.
    u.director.target.z = u.target.z < -46 ? -10 : u.target.z - 14;
    u.director.age = 0;
  }
  if (u.mode !== 'police') return;
  u.strain = u.tension >= 96 ? u.strain + dt : Math.max(0, u.strain - dt * 2);
  if (u.rounds >= 3 && u.tension < 55) finish(s, 'win');
  else if (u.strain >= 12 || !s.resolve) finish(s, 'dispersed');
  else if (s.seconds <= 0) finish(s, 'timeout');
}

export function stepSession(s, input, dt, effects) {
  const u = s.session;
  const { camera, director: d } = u;
  const spectator = camera.kind === 'spectator';
  const frame = propFrame(s);
  const walker = u.crowd.agents[u.escort.id];
  u.escort.moving = !!walker && u.guard && Math.hypot(walker.x - s.player.x, walker.z - s.player.z) < 3.1;
  stepCrowd(u.crowd, {
    escort: u.escort, push: u.push,
    player: s.player, police: u.police, action: u.action, guard: u.guard,
    stage: s.stage, trucks: s.trucks, hazards: s.hazards, effects,
    focus: d.focus, event: d.event, tension: u.tension, time: s.elapsed,
    camera: spectator ? camera : s.player
  }, dt);
  keepInLane(s.player, s.stage, s.trucks);
  s.player.z = Math.max(-72, Math.min(3, s.player.z));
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
  if (pressure > .65 && !u.guard && !u.dash && !u.impact) {
    u.impact = 1.5;
    let loss = 5;
    if (!u.police) {
      const absorbed = Math.min(s.armor, loss);
      s.armor -= absorbed;
      loss -= absorbed;
      // A second contact cannot shorten recovery from a simultaneous slip.
      const duration = .24 * (hasBonus(s.equipped, 'helmet') ? staggerFactor : 1);
      s.stagger = Math.max(s.stagger, duration);
    } else s.stagger = .24;
    s.resolve = bound(s.resolve - loss);
    s.events.push('hit');
  }
  if (u.action || u.guard) s.stamina = bound(s.stamina - (u.guard ? 21 : 19) * dt);
  if (pressure < .1 && !s.stagger) s.resolve = bound(s.resolve + 1.8 * dt);
  if (!s.resolve && u.mode !== 'police') {
    s.resolve = 50;
    s.stagger = 1.3;
    u.action = false;
    s.notice = 'Regroup';
    s.noticeTime = 1.5;
  }
  advanceObjective(s, u, dt);
  if (s.outcome) return;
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
