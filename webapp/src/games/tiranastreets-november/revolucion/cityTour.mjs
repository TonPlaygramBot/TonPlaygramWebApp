import { districts, toWorld, toLocal, directionsTo, walkCity } from './cityWalk.mjs';
import { cancelArcade } from './arcade.mjs';
import { stepCamera } from './sessionCamera.mjs';

export function supportsWalk(config) {
  return !!config && !config.police && (config.mode === 'free' || (config.mode === 'sandbox' && !config.practice));
}

// A venue changes the opening crowd beat and the seeded simulation, never
// the geometry or saved chapter. The original square keeps its original seed.
const openings = ['gather', 'march', 'chant', 'arrival', 'clash', 'gather', 'march'];

export function tourConfig(config) {
  if (!supportsWalk(config)) return config;
  const district = Number.isInteger(config.district) && districts[config.district] ? config.district : 0;
  return { ...config, district, seed: (config.seed + 4099 * district) >>> 0 };
}

export function startTour(session, seed) {
  if (!supportsWalk(session?.config)) return null;
  const district = session.config.district ?? 0;
  session.director.event = openings[district];
  if (session.director.event === 'march') session.director.target.z = -21;
  return {
    district, seed, destination: -1, walking: false, y: 0,
    completed: /** @type {number[]} */ ([]), rounds: districts.map(() => 0),
    passes: districts.map(() => 0), tags: districts.map(() => 0),
    stars: districts.map(() => null), cheerAt: districts.map(() => -1), neonAt: districts.map(() => -1),
    nearby: -1, time: 0, next: { x:0, z:0, distance:0, yaw:0 }
  };
}

function refresh(s) {
  const t = s.tour, world = toWorld(t.district, s.player);
  t.nearby = districts.findIndex(r => Math.hypot(world.x - r.x, world.z - r.z) < 3);
  if (t.destination >= 0) t.next = directionsTo(t.district, s.player, t.destination);
  t.time = .1;
}

export function cityReadings(s) {
  const t = s.tour;
  if (!t) return null;
  const p = toWorld(t.district, s.player);
  return {
    district: t.district, destination: t.destination, walking: t.walking,
    nearby: t.nearby, heading: t.next.yaw - s.session.camera.yaw, distance: t.next.distance,
    distances: districts.map(r => Math.hypot(p.x - r.x, p.z - r.z)),
    completed: [...t.completed], rounds: t.rounds[t.district]
  };
}

// Leaving a gathering keeps the avatar in the same coordinate frame. Travel
// suspends encounters, and a new gathering is created only on explicit join.
export function walkOut(s, destination = -1) {
  const t = s.tour;
  if (!t || s.outcome || !Number.isInteger(destination) || destination < -1 || destination >= districts.length) return false;
  const u = s.session;
  if (u.camera.kind === 'spectator' || (!t.walking && s.contact.risk > 0)) return false;
  if (!t.walking) {
    t.stars[t.district] = s.starMist;
    t.cheerAt[t.district] = s.cheer.usedAt;
    t.neonAt[t.district] = s.neon.usedAt;
    cancelArcade(s);
    u.action = u.guard = u.push = false;
    u.dash = u.impact = s.stagger = s.blur = s.gearNoticeTime = s.noticeTime = 0;
    s.player.vx = s.player.vz = 0;
    s.sprinting = false;
    s.view.held = undefined;
    u.camera.arcade = false;
    if (u.camera.kind === 'follow') u.camera.pitch = Math.min(u.camera.pitch, -.36);
    if (u.camera.kind === 'overview') u.camera.pitch = -1.36;
    s.duel.player.selected = s.duel.player.action = null;
    s.duel.player.reaction = s.duel.player.stun = s.duel.player.fall = 0;
    s.duel.shots.length = s.duel.zones.length = s.duel.effects.length = 0;
    s.duel.sounds.length = s.hazards.length = 0;
    t.walking = true;
  }
  t.destination = destination;
  refresh(s);
  return true;
}

export function stepWalk(s, input, dt) {
  const t = s.tour, u = s.session, p = s.player;
  const { x, y } = stepCamera(u.camera, p, input, dt);
  const magnitude = Math.hypot(x,y);
  s.sprinting = input.sprint && magnitude > .1 && (s.boost > 0 || s.stamina > (s.sprinting ? 0 : 18));
  s.stamina = Math.min(100, Math.max(0, s.stamina + dt * (s.sprinting && !s.boost ? -9 : 17)));
  const speed = (s.sprinting ? 7.6 : 4.2) / Math.max(1,magnitude);
  const ease = 1 - Math.exp(-12*dt);
  const vx = p.vx + (x*speed - p.vx) * ease, vz = p.vz + (-y*speed - p.vz) * ease;
  const moved = walkCity(t.district, p, {x:p.x+vx*dt, z:p.z+vz*dt});
  if (dt > 0) {
    p.vx = (moved.x - p.x) / dt;
    p.vz = (moved.z - p.z) / dt;
  }
  p.x = moved.x;
  p.z = moved.z;
  t.y = moved.y;
  if (Math.hypot(p.vx,p.vz) > .12) u.playerYaw = Math.atan2(-p.vx,-p.vz);
  if ((t.time -= dt) <= 0) refresh(s);
}

// Two calls or a call plus one pass / colour point completes the district.
// Save partial progress in this run only, even if Turi revisits a street.
export function scoreTour(s) {
  const t = s.tour;
  if (!t || t.walking) return;
  const u = s.session, i = t.district;
  t.rounds[i] = u.rounds;
  t.passes[i] = u.item.score;
  t.tags[i] = s.duel.score;
  if (!u.rounds || u.rounds < 2 && !u.item.score && !s.duel.score || t.completed.includes(i)) return;
  t.completed.push(i);
  s.notice = districts[i].short + ' ✓  ·  ' + t.completed.length + '/' + districts.length;
  s.noticeTime = 3;
  s.events.push('encore');
}

export function joinDistrict(s, create) {
  const t = s.tour;
  if (!t?.walking || s.outcome) return false;
  refresh(s);
  const i = t.nearby;
  if (i < 0) return false;
  const u = s.session, p = toLocal(i, toWorld(t.district, s.player));
  const next = create(0, false, {...u.config, seed:t.seed, district:i});
  const live = next.session;
  Object.assign(next.player, {x:p.x,z:p.z});
  // Preserve the actual world-space view when the local lane rotates.
  const yaw = u.camera.yaw - districts[t.district].yaw + districts[i].yaw;
  Object.assign(live.camera, u.camera, {yaw: Math.atan2(Math.sin(yaw),Math.cos(yaw)), arcade:false});
  live.playerYaw = -live.camera.yaw;
  live.rounds = t.rounds[i];
  live.item.score = live.relief = t.passes[i];
  if (u.item.phase === 'equipped' || u.item.phase === 'packed') live.item.phase = 'packed';
  next.elapsed = s.elapsed;
  next.nextEffect += s.elapsed;
  next.stamina = s.stamina;
  next.resolve = s.resolve;
  next.boost = s.boost;
  next.equipped = {...s.equipped};
  next.duel.player.armor = next.armor = s.armor;
  for (const pickup of next.gearPickups) pickup.taken = !!s.equipped[pickup.id];
  next.cheer.taken = s.cheer.taken;
  next.cheer.usedAt = t.cheerAt[i];
  next.neon.usedAt = t.neonAt[i];
  next.starMist = t.stars[i] ?? next.starMist;
  if (next.starMist) next.starMist.glove.taken = !!s.starMist?.glove.taken;
  next.duel.score = t.tags[i];
  next.duel.serial = s.duel.serial;
  next.duel.player.health = s.duel.player.health;
  next.duel.player.ammo = {...s.duel.player.ammo};
  next.duel.bob = s.duel.bob;
  next.duel.shake = s.duel.shake;
  next.tour = {...t, walking:false, district:i, y:0, destination:-1, nearby:-1};
  next.notice = districts[i].short + ' · Lead two calls';
  next.noticeTime = 2.6;
  next.events.push('rally');
  Object.assign(s, next);
  return true;
}
