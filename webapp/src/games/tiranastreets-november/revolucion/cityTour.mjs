import { createReportage, stopReport } from './reportage.mjs';
import { contestReadings, decideDistrict, startContest } from './districtContest.mjs';
import { conditionStride, createCondition } from './recovery.mjs';
import { createSupplies, supplyLimits } from './streetSupplies.mjs';
import { clearBays, createDistrictLife, leaveGathering, resumeGathering, opening } from './districtLife.mjs';
import { createFootTravel } from './cityRide.mjs';
import { districts, toWorld, toLocal, directionsTo, refreshGuide, walkCity, leavesLane, gatheringAt } from './cityWalk.mjs';
import { startStreetKit } from './streetKit.mjs';
import { createTraffic } from './cityTraffic.mjs';
import { novaStock, rememberStreet, restoreStreet } from './streetStatus.mjs';
import { resetLiveContact } from './contact.mjs';
import { leaveCustody } from './custody.mjs';
import { cancelArcade } from './arcade.mjs';
import { startLight } from './mistLight.mjs';
import { createResponse } from './playerResponse.mjs';
import { resetObstacles } from './streetObstacles.mjs';
import { stepCamera, turnCamera } from './sessionCamera.mjs';
import { keepInLane } from './streetLayout.mjs';
import { createTrucks } from './waterCycle.mjs';
import { toptaniIndex } from './toptani.mjs';

export function supportsWalk(config) {
  return !!config && (config.mode === 'free' || (config.mode === 'sandbox' && !config.practice));
}

// A venue changes the opening crowd beat and the seeded simulation, never
// the geometry or saved chapter. The original square keeps its original seed.
const parked = districts.map((_, i) => createTrucks(0, i));
const sandboxCorner = createTrucks(0,toptaniIndex,false);
const wrap = yaw => Math.atan2(Math.sin(yaw), Math.cos(yaw));

export function tourConfig(config) {
  if (!supportsWalk(config)) return config;
  const district = Number.isInteger(config.district) && districts[config.district] ? config.district : 0;
  return { ...config, district, seed: (config.seed + 4099 * district) >>> 0 };
}

export function startTour(session, seed) {
  if (!supportsWalk(session?.config)) return null;
  const district = session.config.district ?? 0;
  opening(session.director,district,session.mode==='free');
  if (session.mode==='free' && district===toptaniIndex) session.target.z=session.director.focus.z+2.4;
  return {
    report:session.mode==='free' ? createReportage() : null,
    contest:session.mode==='free' ? startContest(districts.length) : null,
    care:session.mode === 'free' ? createCondition() : null,
    life:session.mode === 'free' ? createDistrictLife() : null,
    supplies:session.mode === 'free' ? createSupplies() : null,
    streetKit:session.mode === 'free' ? startStreetKit() : null,
    ride:session.mode === 'free' ? createFootTravel() : null,
    district, seed, destination: -1, guided: false, walking: false, y: 0,
    leftLane: false, joinSerial: 0, traffic: createTraffic(session.config.seed,session.mode === 'free'),
    kit: /** @type {import('./arcade.mjs').Kit | null} */ (null),
    aim: /** @type {{kind:string,pitch:number,travelPitch:number}|null} */ (null),
    progress: districts.map(() => 0),
    completed: /** @type {number[]} */ ([]), rounds: districts.map(() => 0),
    passes: districts.map(() => 0), tags: districts.map(() => 0),
    status: districts.map(()=>null),
    stars: districts.map(() => null), cheerAt: districts.map(() => -1), neonAt: districts.map(() => -1),
    waypoints: /** @type {Array<{x:number,y:number,z:number}>} */ ([]),
    bend: /** @type {{direction:string,meters:number}|null} */ (null),
    nearby: -1, time: 0, next: { x:0, z:0, distance:0, yaw:0 }
  };
}

function refresh(s) {
  const t = s.tour, world = toWorld(t.district, s.player);
  t.nearby = districts.findIndex(r => Math.hypot(world.x - r.x, world.z - r.z) < 3);
  refreshGuide(t,s.player);
  t.time = .1;
}

export function cityReadings(s) {
  const t = s.tour;
  if (!t) return null;
  const district=t.district, open=!!t.ride;
  const origin={x:s.player.x,z:s.player.z};
  // Most HUD refreshes need one bearing only. Compute list distances
  // lazily from this snapshot when opening the map or suggesting a walk.
  let distances;
  return {
    district: t.district, destination: t.destination, walking: t.walking,
    nearby: t.nearby, heading: t.next.yaw - s.session.camera.yaw, distance: t.next.distance,
    origin, open, yaw:s.session.camera.yaw-districts[district].yaw,
    bend:t.destination>=0 ? t.bend : null,
    get distances() {
      return distances ??= districts.map((_,i)=>directionsTo(district,origin,i,open).distance);
    },
    contest: contestReadings(t), completed: [...t.completed], rounds: t.rounds[t.district]
  };
}

// A map pin only changes directions. Keep the current encounter and all
// held inputs until the actual boundary crossing. Photo walks and relay
// legs still use explicit departures and stops.
export function guideDistrict(s, destination) {
  const t = s.tour;
  if (!t?.life || s.outcome || !Number.isInteger(destination) ||
      destination < -1 || destination >= districts.length) return false;
  if (t.report && t.report.district !== destination) stopReport(s);
  t.destination = !t.walking && destination === t.district ? -1 : destination;
  t.guided = t.destination >= 0;
  refresh(s);
  return true;
}

// A natural exit and a menu departure share the same transition. Suspend
// transient contact input but keep the movement vector in the current frame.
export function walkOut(s, destination = -1) {
  const t = s.tour;
  if (!t || s.outcome || !Number.isInteger(destination) || destination < -1 || destination >= districts.length) return false;
  const u = s.session;
  if (u.camera.kind === 'spectator' || s.contact.risk > 0 || u.field?.player.rescue) return false;
  if (!t.walking) {
    scoreTour(s);
    if (s.outcome) return false;
    // Leaving clears the fall timer. Apply its normal recovery once, so
    // the same exhaustion cannot cost another street on arrival.
    if (t.contest && s.duel.player.health<=0) s.duel.player.health=65;
    t.leftLane = false;
    t.status[t.district] = rememberStreet(s);
    resetLiveContact(s);
    leaveGathering(s);
    t.stars[t.district] = s.starMist;
    t.cheerAt[t.district] = s.cheer.usedAt;
    t.neonAt[t.district] = s.neon.usedAt;
    t.kit = s.duel.player.selected;
    if (t.streetKit && t.kit) t.streetKit.current = t.kit;
    cancelArcade(s);
    resetObstacles(s);
    Object.assign(s.duel.light,startLight());
    s.feedback = createResponse();
    u.camera.focusLoad = 0;
    u.guide = null;
    u.arrival = 0;
    s.chanting = u.calling = u.action = u.guard = u.push = false;
    u.dash = u.dashX = u.dashY = u.cooldown = u.pushTime = u.impact = 0;
    s.stagger = s.blur = s.gearNoticeTime = s.noticeTime = 0;
    s.view.held = undefined;
    u.camera.arcade = false;
    // The third-person boom must stay above the street while the kit is
    // packed. Restore the original aim if the player did not change views.
    const {kind, pitch} = u.camera;
    turnCamera(u.camera,0,0);
    t.aim = t.kit && pitch !== u.camera.pitch ? {kind, pitch, travelPitch:u.camera.pitch} : null;
    Object.assign(s.duel.player, { selected:null, action:null, reaction:0, stun:0, fall:0,
      dash:0, cooldown:0, rest:0, slow:0, guard:0, reach:0 });
    s.duel.shots.length = s.duel.zones.length = s.duel.effects.length = 0;
    s.duel.sounds.length = s.hazards.length = 0;
    t.walking = true;
  }
  if (t.report && t.report.district!==destination) stopReport(s);
  t.guided = false;
  t.destination = destination;
  refresh(s);
  return true;
}

// Called after integrating the stick and before the encounter lane clamps.
// Keep the exact continuous step on the same pavement instead of moving to
// a departure point. A wall or a pending arrest keeps the normal collision.
export function tryLeave(s, previousX, previousZ) {
  const t = s.tour, p = s.player;
  if (!t || t.walking || (p.x === previousX && p.z === previousZ) || !leavesLane(t.district,p,!!t.ride,!!t.life)) return false;
  const guided = t.guided;
  if (!walkOut(s,guided ? t.destination : -1)) return false;
  t.guided = guided;
  const moved = walkCity(t.district, {x:previousX,z:previousZ}, p,!!t.ride,true,!!t.life);
  p.x = moved.x;
  p.z = moved.z;
  t.y = moved.y;
  t.leftLane = true;
  return true;
}

export function stepWalk(s, input, dt, create) {
  const t = s.tour, u = s.session, p = s.player;
  if (!t?.walking || s.outcome || !(dt > 0) || u.camera.kind === 'spectator') return;
  const { x, y } = stepCamera(u.camera, p, input, dt);
  const magnitude = Math.hypot(x,y);
  s.sprinting = input.sprint && magnitude > .1 && (s.boost > 0 || s.stamina > (s.sprinting ? 0 : 18));
  s.stamina = Math.min(100, Math.max(0, s.stamina + dt * (s.sprinting && !s.boost ? -9 : 17)));
  const speed = conditionStride(t.care) * (s.sprinting ? 7.6 : 4.2) / Math.max(1,magnitude);
  const ease = 1 - Math.exp(-12*dt);
  const vx = p.vx + (x*speed - p.vx) * ease, vz = p.vz + (-y*speed - p.vz) * ease;
  const moved = clearBays(t,p,walkCity(t.district, p, {x:p.x+vx*dt, z:p.z+vz*dt},!!t.ride,true,!!t.life));
  p.vx = (moved.x - p.x) / dt;
  p.vz = (moved.z - p.z) / dt;
  p.x = moved.x;
  p.z = moved.z;
  t.y = moved.y;
  if (u.camera.kind === 'first') u.playerYaw = -u.camera.yaw;
  else if (Math.hypot(p.vx,p.vz) > .12) u.playerYaw = Math.atan2(-p.vx,-p.vz);
  if (!t.leftLane && leavesLane(t.district, p,!!t.ride,!!t.life)) t.leftLane = true;
  // Skip intermediate gatherings on a pinned route.
  if (create && (t.destination < 0 || t.guided) && !s.contact.risk) {
    const i = gatheringAt(t.district, p, !t.leftLane);
    if (i >= 0 && (!t.guided || i === t.destination) && enter(s,create,i,true)) return;
  }
  if ((t.time -= dt) <= 0) refresh(s);
}

// Five points is a full alternative to the two call-based routes.
export const actionGoal = 5;
// Save partial progress in this run only, even if Turi revisits a street.
export function scoreTour(s,dt=0) {
  const t = s.tour;
  if (!t || t.walking) return;
  if (t.guided && (t.time -= dt) <= 0) refresh(s);
  const u = s.session, i = t.district;
  t.rounds[i] = u.rounds;
  t.progress[i] = u.progress;
  t.passes[i] = u.item.score;
  t.tags[i] = s.duel.score;
  const calls = u.rounds >= 2 || u.rounds >= 1 && (u.item.score || s.duel.score);
  if (t.completed.includes(i)) return;
  const previous=t.contest?.zones[i].owner;
  if (!decideDistrict(s,!!calls || s.duel.score>=actionGoal,dt)) {
    if (!previous && t.contest?.zones[i].owner==='police') {
      if (u.calling) u.calling = u.action = s.chanting = false;
      s.notice=districts[i].short+' · Zona e policisë · Rigrupohu';
      s.noticeTime=3;
      if (!s.outcome) s.events.push('clashCounter');
    }
    return;
  }
  if (u.calling) u.calling = u.action = s.chanting = false;
  t.completed.push(i);
  // One refill per district, never on repeat entries.
  if (s.duel.score >= actionGoal) {
    const stock = s.duel.player.ammo;
    stock.nova = Math.min(novaStock,stock.nova + 1);
    stock.flare = Math.min(supplyLimits.flare,stock.flare + 1);
    stock.ink = Math.min(supplyLimits.ink,stock.ink + 2);
    stock.chalk = Math.min(supplyLimits.chalk,stock.chalk + 2);
  }
  s.notice = districts[i].short + ' ✓  ·  ' + t.completed.length + '/' + districts.length;
  s.noticeTime = 3;
  if (!s.outcome) s.events.push('encore');
}

// Retain the city, supplies and results when the player chooses to roam
// after a result. A failed encounter can be resumed outside the gathering.
export function continueTour(s) {
  if (!s.tour?.contest || !s.outcome) return false;
  const arrested=s.outcome==='arrested';
  if (arrested && s.player.custodyPose && !s.session.inCustody) scoreTour(s);
  if (s.tour.contest.winner) s.tour.contest.acknowledged=true;
  s.outcome='';
  cancelArcade(s);
  resetLiveContact(s);
  s.session.exhausted=false;
  if (arrested) {
    leaveCustody(s);
    s.contact.respite=1;
    s.resolve=Math.max(50,s.resolve);
    s.stamina=Math.max(45,s.stamina);
    if (!s.tour.walking) walkOut(s);
  }
  return true;
}

export function joinDistrict(s, create) {
  const t = s.tour;
  if (!t?.walking || (t.ride?.active ?? -1)>=0 || s.outcome || s.contact.risk || s.session.camera.kind === 'spectator') return false;
  refresh(s);
  return t.nearby >= 0 && enter(s, create, t.nearby, false);
}

function enter(s, create, i, automatic) {
  const t = s.tour;
  const u = s.session, p = toLocal(i, toWorld(t.district, s.player));
  // Wait for clearance alongside a parked vehicle. Joining at a point
  // inside its collider would snap Turi sideways on the following tick.
  const x = p.x, z = p.z;
  const record = t.life?.records[i];
  keepInLane(p,0,record?.trucks ?? (!t.life && i===toptaniIndex ? sandboxCorner : parked[i]));
  if (x !== p.x || z !== p.z) return false;
  stopReport(s);
  const next = create(0, false, {...u.config, seed:t.seed, district:i});
  const live = next.session;
  // Positions use both translation and rotation. Velocity and facing use
  // just the rotation, with the camera's clockwise yaw in the other sense.
  const angle = districts[t.district].yaw - districts[i].yaw;
  const c = Math.cos(angle), sn = Math.sin(angle);
  const {vx,vz} = s.player;
  Object.assign(next.player, {x:p.x,z:p.z, vx:c*vx+sn*vz, vz:c*vz-sn*vx});
  // A manual entry should retain the same inventory selection as crossing
  // the ring on foot. Never carry over a pressed button or an action.
  const kit = automatic || t.streetKit ? t.kit : null;
  // SessionLook captures fingers for the life of this camera. An automatic
  // crossing changes axes, but should not interrupt a held drag or pinch.
  live.camera = u.camera;
  live.camera.yaw = wrap(u.camera.yaw-angle);
  live.camera.arcade = !!kit;
  if (kit && t.aim?.kind === u.camera.kind && t.aim.travelPitch === u.camera.pitch) {
    live.camera.pitch = t.aim.pitch;
  }
  live.playerYaw = wrap(u.playerYaw+angle);
  next.duel.player.selected = kit;
  next.duel.player.facing = -live.playerYaw;
  live.rounds = t.rounds[i];
  live.progress = t.progress[i];
  live.item.score = live.relief = t.passes[i];
  if (u.item.phase === 'equipped' || u.item.phase === 'packed') {
    live.item.phase = automatic ? u.item.phase : 'packed';
  }
  next.elapsed = s.elapsed;
  next.nextEffect += s.elapsed;
  next.sprinting = s.sprinting;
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
  restoreStreet(next,t.status[i]);
  resumeGathering(next,record);
  next.duel.score = t.tags[i];
  next.duel.bestChain = s.duel.bestChain;
  next.duel.serial = s.duel.serial;
  next.duel.player.health = s.duel.player.health;
  next.duel.player.ammo = {...s.duel.player.ammo};
  next.duel.bob = s.duel.bob;
  next.duel.shake = s.duel.shake;
  Object.assign(t,{walking:false, guided:false, district:i, y:0, destination:-1, nearby:-1, leftLane:false, kit:null, aim:null});
  if (t.streetKit) t.streetKit.marks.length = 0;
  refreshGuide(t,next.player);
  t.joinSerial++;
  next.tour = t;
  next.notice = districts[i].short + ' · 5 pikë ose 2 thirrje';
  next.noticeTime = 2.6;
  next.events.push('rally');
  Object.assign(s, next);
  return true;
}
