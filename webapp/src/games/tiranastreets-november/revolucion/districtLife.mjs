// A district owns its cast and vehicles for one Free Protest run. The street
// frame belongs to the camera and player, and can change at every crossing.
import { districts, toLocal, toWorld, walkCity } from './cityWalk.mjs';
import { createCrowd, stepCrowd } from './crowdSim.mjs';
import { districtKarts, placeByKarts } from './kartFootpath.mjs';
import { startDirector, direct } from './director.mjs';
import { createTrucks, moveTrucks } from './waterCycle.mjs';
import { createField, resetField } from './fieldTeams.mjs';
import { mediaBay } from './newsroom.mjs';
import { vanBay } from './parkedVan.mjs';
import { recoverOfficer } from './officerCondition.mjs';

const openings = ['gather', 'march', 'chant', 'arrival', 'clash', 'gather', 'march'];
export function opening(director, index) {
  director.event = openings[index];
  if (director.event === 'march') director.target.z = -21;
}

function district(index, session, trucks) {
  const { crowd, director, config, tension, weather } = session;
  return { index, crowd, director, config, tension, weather, trucks, mode:'free',
    field:session.field ?? createField(crowd),
    van:/** @type {import('./parkedVan.mjs').VanState | undefined} */ (undefined),
    x:0, y:0, z:0, yaw:0, distance:0, pending:0, patrolAge:-1, action:false };
}

/** @typedef {ReturnType<typeof district>} District */
export function createDistrictLife() {
  return {
    records: /** @type {(District | null)[]} */ (districts.map(()=>null)),
    visible: /** @type {District[]} */ ([]),
  };
}

function arrive(t, config, index) {
  const seed = (t.seed + 4099 * index) >>> 0;
  const director = startDirector(seed);
  opening(director,index);
  const crowd = createCrowd(config.count,seed,config.tension,index,true);
  placeByKarts(crowd,districtKarts(t.ride,index));
  return district(index,{crowd,director,config,tension:config.tension,weather:config.weather},createTrucks(0,index));
}

// End transient exchanges without losing identities, condition or positions.
// No references to the player, camera, renderer or previous tour are retained.
export function leaveGathering(s) {
  const t = s.tour;
  if (!t.life) return;
  const record = t.life.records[t.district] = district(t.district,s.session,s.trucks);
  resetField(record.field,record.crowd);
  record.patrolAge = s.patrolAge;
  record.van = s.duel.van;
  for (const a of record.crowd.agents) {
    a.paired = a.challenge = false;
    a.contactId = a.nearId = -1;
    a.contactTime = a.playerPress = 0;
    a.playerTouch = false;
    const v = a.duel;
    v.action = null;
    v.brain = v.surge = undefined;
    v.reach = v.guard = v.yieldTime = v.panelHit = v.stun = v.fall = v.reaction = v.slow = 0;
    v.novaBrace = 0;
    v.prevX = v.prevZ = undefined;
    v.panelDown = false;
  }
  // The active patch clock ended with the encounter. The vehicle retains
  // its partial tank and any service in progress.
  for (const truck of record.trucks) {
    if (truck.state === 'flow') {
      truck.state = 'parked';
      truck.flowAge = 0;
    }
  }
}

// Attach exactly the objects the player just saw on the approach. Rebuild
// only session-local input/interaction state, using fresh poses for an
// unvisited district. The arcade collider array must share these actors.
export function resumeGathering(next, record) {
  if (!record) return;
  const u = next.session;
  u.crowd = record.crowd;
  u.field = record.field;
  u.tension = record.tension;
  u.director = record.director;
  u.weather = record.weather;
  u.target.x = u.director.focus.x - 1.5;
  u.target.z = u.director.focus.z + 2.4;
  for (const a of u.crowd.agents) {
    const fresh = next.duel.actors[a.id].duel;
    if (!a.duel) a.duel = fresh;
    else {
      // Transient per-round ids must not shadow a subsequent group event.
      a.duel.groupLoad = a.duel.lastRound = 0;
      if (a.duel.withdraw || a.duel.rejoin || a.duel.painted) next.duel.engaged = true;
    }
    a.duel.facing = -a.yaw;
  }
  next.duel.actors = u.crowd.agents;
  next.trucks = record.trucks;
  if (record.van) next.duel.van = record.van;
  next.patrolAge = record.patrolAge;
  for (const truck of next.trucks) truck.lastRound = -1;
}

// Keep the live player absent from the interaction and scoring systems.
// A pedestrian on a marked walk is visible only to the passing solver.
const absent = Object.freeze({ x:0, z:50, vx:0, vz:0 });
const dry = Object.freeze([]);
function advance(record, time, delta, visitor, driving, pedestrian, karts) {
  const { crowd, director, trucks } = record;
  moveTrucks(trucks,delta);
  if (record.patrolAge>=0) record.patrolAge += delta;
  for (const a of crowd.agents) {
    if (a.duel) {
      if (a.duel.withdraw || a.duel.rejoin) recoverOfficer(a,delta);
      a.duel.panelRest = Math.max(0,a.duel.panelRest-delta);
      a.duel.rest = Math.max(0,a.duel.rest-delta);
    }
    if (!driving || a.side>0) continue;
    // Keep the line's existing reaction to a passing kart.
    const dx = a.x - visitor.x, dz = a.z - visitor.z;
    const along = dx * visitor.dx + dz * visitor.dz;
    const side = dz * visitor.dx - dx * visitor.dz;
    if (along < -1.6 || along > 7 || Math.abs(side) >= 1.55) continue;
    const shift = Math.sign(side || (a.id%2 ? 1 : -1))*Math.min(1.55-Math.abs(side),delta*3);
    a.x -= shift * visitor.dz;
    a.z += shift * visitor.dx;
    a.vx -= shift * visitor.dz;
    a.vz += shift * visitor.dx;
  }
  stepCrowd(crowd,{mode:'free',stage:0,player:absent,camera:visitor,pedestrian,karts,trucks,hazards:dry,
    focus:director.focus,event:director.event,tension:record.tension,time},delta);
  direct(record,undefined,delta);
}

// Contacts in the live gathering keep their normal fixed clock. Neighbouring
// districts use a slower clock, staggered by district. Outside the streamed
// area the same records sleep until Turi comes back.
export function stepDistricts(s, dt) {
  const t = s.tour;
  if (!t?.life || !(dt>0)) return;
  const world = toWorld(t.district,s.player);
  const driving = t.ride.active >= 0;
  for (let i=0; i<districts.length; i++) {
    if (!t.walking && i===t.district) continue;
    const d = districts[i];
    if (Math.abs(d.x-world.x)>320 || Math.abs(d.z-world.z)>320) continue;
    const visitor = toLocal(i,world);
    const distance = Math.hypot(visitor.x,Math.max(0,visitor.z,-70-visitor.z));
    if (distance>245) continue;
    let record = t.life.records[i];
    if (!record) {
      record = t.life.records[i] = arrive(t,s.session.config,i);
      record.pending = -i*.011;
    }
    record.pending += dt;
    const interval = distance<28 ? 1/15 : distance<92 ? 1/8 : 1/5;
    if (record.pending+1e-8 < interval) continue;
    let pedestrian;
    if (driving) {
      const yaw = t.ride.parked[t.ride.active].yaw - d.yaw;
      visitor.dx = -Math.sin(yaw);
      visitor.dz = -Math.cos(yaw);
    } else if (t.walking && distance<16 && s.session.camera.kind!=='spectator') {
      // Distance is to the centreline. Include both the edge of the
      // walking strip (8.7 m) and a full passing approach (6 m).
      // Position and velocity must agree on the local street axes even
      // before the visitor joins and switches their own district frame.
      const angle=districts[t.district].yaw-d.yaw;
      const c=Math.cos(angle), sn=Math.sin(angle), {vx,vz}=s.player;
      pedestrian={session:record,trucks:record.trucks,player:{
        x:visitor.x,z:visitor.z,level:visitor.y+t.y,vx:c*vx+sn*vz,vz:c*vz-sn*vx
      }};
    }
    advance(record,s.elapsed,record.pending,visitor,driving,pedestrian,districtKarts(t.ride,i));
    record.pending = 0;
  }
}

// Rotation and translation into the player's current frame. The distance is
// to the entire avenue, so a crowd is also visible from its far entrance.
export function visibleDistricts(s) {
  const t = s.tour;
  if (!t?.life) return [];
  const { records, visible } = t.life;
  visible.length = 0;
  const world = toWorld(t.district,s.player);
  for (const r of records) {
    if (!r || (!t.walking && r.index===t.district)) continue;
    const eye = toLocal(r.index,world);
    r.distance = Math.hypot(eye.x,Math.max(0,eye.z,-70-eye.z));
    if (r.distance>245) continue;
    const local = toLocal(t.district,districts[r.index]);
    r.x = local.x;
    r.y = local.y;
    r.z = local.z;
    r.yaw = districts[r.index].yaw - districts[t.district].yaw;
    visible.push(r);
  }
  return visible.sort((a,b)=>a.distance-b.distance || a.index-b.index);
}

const vanCos = Math.cos(vanBay.yaw), vanSin = Math.sin(vanBay.yaw);
function aroundVan(t, index, from, p, kart) {
  const margin = kart ? .78 : .34;
  const side = vanBay.halfWidth + margin, end = vanBay.halfDepth + margin;
  const dx = p.x-vanBay.x, dz = p.z-vanBay.z;
  let x = vanCos*dx - vanSin*dz, z = vanSin*dx + vanCos*dz;
  if (Math.abs(x)>=side || Math.abs(z)>=end) return;
  const prev = toLocal(index,toWorld(t.district,from));
  const px = prev.x-vanBay.x, pz = prev.z-vanBay.z;
  const u = vanCos*px-vanSin*pz, v = vanSin*px+vanCos*pz;
  // Slide along the rotated body, keeping the tangent of the input step.
  // Allow the player to escape if the bay streamed in around them.
  if (Math.abs(u)>=side-1e-6) x = Math.sign(u)*side;
  else if (Math.abs(v)>=end-1e-6) z = Math.sign(v)*end;
  else return;
  p.x = vanBay.x + vanCos*x + vanSin*z;
  p.z = vanBay.z - vanSin*x + vanCos*z;
  return walkCity(t.district,from,toLocal(t.district,toWorld(index,p)),true);
}

// Keep the visible parked bodies solid while the camera is in a different
// district frame. Use the same shoulder clearance as the active lane, but
// allow passing around the outside when the pavement actually continues.
export function clearBays(t, from, next, kart=false) {
  if (!t.life) return next;
  const world = toWorld(t.district,next);
  for (const r of t.life.records) {
    if (!r) continue;
    const p = toLocal(r.index,world);
    if (Math.abs(p.y)>1 || p.z>2 || p.z< -78) continue;
    if (Math.abs(p.x-vanBay.x)<6 && Math.abs(p.z-vanBay.z)<6) {
      const moved = aroundVan(t,r.index,from,p,kart);
      if (moved) return moved;
    }
    if (Math.abs(p.x)>12) continue;
    const margin=kart ? .78 : .34;
    const widthVan=mediaBay.halfWidth+margin,endVan=mediaBay.halfDepth+margin;
    if (Math.abs(p.x-mediaBay.x)<widthVan && Math.abs(p.z-mediaBay.z)<endVan) {
      const prev=toLocal(r.index,toWorld(t.district,from));
      if (Math.abs(prev.x-mediaBay.x)>=widthVan-1e-6) p.x=mediaBay.x+Math.sign(prev.x-mediaBay.x)*widthVan;
      else if (Math.abs(prev.z-mediaBay.z)>=endVan-1e-6) p.z=mediaBay.z+Math.sign(prev.z-mediaBay.z)*endVan;
      else continue;
      return walkCity(t.district,from,toLocal(t.district,toWorld(r.index,p)),true);
    }
    const width = kart ? 2.65 : 2.35, depth = kart ? 4.7 : 4.1;
    for (const car of r.trucks) {
      if (car.offStreet || car.state==='refill' || car.visible===false ||
          Math.abs(p.x-car.x)>=width || Math.abs(p.z-car.z)>=depth) continue;
      const before = toLocal(r.index,toWorld(t.district,from));
      const dx = before.x-car.x, dz = before.z-car.z;
      // A returning vehicle must never trap a player already inside its bay.
      if (Math.abs(dx)<width && Math.abs(dz)<depth) continue;
      if (Math.abs(dx)>=width) p.x = car.x+Math.sign(dx)*width;
      else p.z = car.z+Math.sign(dz)*depth;
      const clipped = toLocal(t.district,toWorld(r.index,p));
      return walkCity(t.district,from,clipped,true);
    }
  }
  return next;
}
