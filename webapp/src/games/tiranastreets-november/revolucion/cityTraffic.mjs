// Only the open street layer owns this traffic. Actors, camera and cars
// all use the current gathering's local coordinates until the next join.
import { paths, streetLanes, districts, toLocal, walkCity } from './cityWalk.mjs';
import { createFoot, stepFoot } from './patrolFoot.mjs';

/** @typedef {'hatch'|'sedan'|'van'|'lancia'} Model */
/** @typedef {'pass'|'approach'|'brake'|'exit'|'pursuit'|'return'|'depart'} Phase */
/** @typedef {ReturnType<typeof vehicle>} Vehicle */
const fleet = /** @type {const} */ (['van','hatch','sedan']);
const speed = 10.8, braking = .58;
const clamp = (x,low,high) => Math.max(low,Math.min(x,high));
const unit = x => clamp(x,0,1);
const smooth = x => unit(x)**2 * (3 - 2 * unit(x));

export function createTraffic(seed, dedicated = false) {
  return {
    car: /** @type {Vehicle|null} */ (null),
    leaving: /** @type {Vehicle|null} */ (null), frame:0,
    dedicated, crew: createFoot(dedicated), wait:1.25, arrival:0,
    cursor:(seed >>> 0) % fleet.length,
    nextLancia:true, completed:0, hit:0, pressed:false
  };
}

// Use the same authored corridor endpoints and bridge heights as Turi.
// Select a nearby paved stretch long enough for the full vehicle. Only
// re-evaluate on entry or after a car has left the encounter.
function findRoad(index,p,camera,open = false, mapped = false) {
  let best = -Infinity, road;
  const eyeX = Math.sin(camera.yaw), eyeZ = -Math.cos(camera.yaw);
  for (const edge of mapped ? streetLanes(index,p) : paths) {
    const a = toLocal(index,edge.a), b = toLocal(index,edge.b);
    const length = Math.hypot(b.x-a.x,b.z-a.z);
    if (length < 23) continue;
    const dx = (b.x-a.x)/length, dz = (b.z-a.z)/length;
    const along = clamp((p.x-a.x)*dx+(p.z-a.z)*dz,0,length);
    const distance = Math.hypot(p.x-a.x-along*dx,p.z-a.z-along*dz);
    if (distance > edge.width/2+6) continue;
    for (const sign of [1,-1]) {
      const at = sign === 1 ? along : length-along;
      if (at < 15) continue;
      const facing = -(dx*eyeX+dz*eyeZ)*sign;
      const score = facing*10-distance*2+Math.min(length-at,12)*.55+Math.min(at,26)*.25;
      if (score <= best) continue;
      best = score;
      const origin = sign === 1 ? a : b;
      const side = Math.min(2.32,edge.width/2-2.04);
      road = {
        mapped, x:origin.x - sign*dz*side, y:origin.y, z:origin.z + sign*dx*side,
        dx:sign*dx, dz:sign*dz, dy:sign*(b.y-a.y)/length,
        position:Math.max(2.6,at-31), end:Math.min(length-2.6,at+32), at
      };
    }
  }
  // Prefer authored traffic lanes. A secondary street ends exactly at
  // its mapped junction. Don't extrapolate across a plaza or a footway.
  if (mapped) return road;
  if (!road && open) return findRoad(index,p,camera,false,true);
  if (road) {
    // A graph edge can end at a junction or in the middle of a plaza.
    // Continue the selected lane across connected paving so a pass does
    // not fade out in front of Turi. Check both front corners at spawn,
    // never in the frame loop. Reject a change of deck or a sharp bend.
    const r = road, start = r.end;
    const projected = (p.x-r.x)*r.dx + (p.z-r.z)*r.dz;
    const supported = (at,side) => {
      const corner = {x:r.x + r.dx*at - side*r.dz, z:r.z + r.dz*at + side*r.dx};
      const surface = walkCity(index,corner,corner);
      return Math.hypot(surface.x-corner.x,surface.z-corner.z) < .01 &&
        Math.abs(surface.y - r.y - r.dy*at) < .08;
    };
    for (let end = start + 1; end <= projected + 18; end++) {
      if (!supported(end+2.6,-1.05) || !supported(end+2.6,1.05)) break;
      r.end = end;
    }
    r.at = Math.min(projected,r.end);
    r.position = Math.max(2.6,r.at-31);
  }
  return road;
}

/** @param {Model} kind @param {NonNullable<ReturnType<typeof findRoad>>} road */
function vehicle(kind,road) {
  const pass = kind === 'lancia';
  const v = {
    kind, road, phase: /** @type {Phase} */ (pass ? 'pass' : 'approach'),
    x:0, y:0, z:0, yaw:Math.atan2(-road.dx,-road.dz),
    age:0, distance:0, door:0, speed:pass ? 6.4 : speed, brake:false,
    length:kind === 'van' || pass ? 5 : 4.5, colour:0, opacity:0
  };
  advance(v,0);
  return v;
}

function advance(v,dt) {
  const r = v.road, stride = Math.min(r.end-r.position,v.speed*dt);
  r.position += stride;
  v.distance += stride;
  v.x = r.x + r.position*r.dx;
  v.y = r.y + r.position*r.dy;
  v.z = r.z + r.position*r.dz;
  v.opacity = Math.min(smooth(v.distance/3),smooth((r.end-r.position)/3));
}

const names = {van:'Volkswagen',hatch:'Fiat Punto',sedan:'Audi A8',lancia:'Lancia'};
const labels = {
  pass:'Lancia', approach:'Patrullë', brake:'Frenim', exit:'Mbërritje',
  pursuit:'Ndjekje', return:'Kthim', depart:'Largim'
};

export function trafficReadings(s) {
  const traffic = s.tour?.traffic, v = traffic?.car;
  if (!s.tour?.walking || !v || s.outcome || s.contact.risk) return null;
  const dx = v.x-s.player.x, dz = v.z-s.player.z, camera = s.session.camera;
  const distance = Math.hypot(dx,dz);
  const angle = Math.atan2(dx,-dz) - camera.yaw;
  const lancia = v.kind === 'lancia';
  // A festival stamp is a direct colour interaction with the passing car.
  // The same check drives the HUD and consumes a single input edge.
  const canStamp = lancia && !v.brake && v.colour < 3 && traffic.hit <= .16 &&
    v.opacity > .9 && distance < 20 && camera.kind !== 'spectator' &&
    (camera.kind === 'overview' || Math.cos(angle) > .72);
  return {
    title: lancia ? 'Lancia' : (traffic.dedicated ? 'Operacionalja' : names[v.kind]) + ' · ' + labels[v.phase],
    distance:Math.round(distance), heading:Math.atan2(Math.sin(angle), Math.cos(angle)),
    phase:v.phase, colour:v.colour, completed:traffic.completed, lancia, canStamp, hit:traffic.hit > 0
  };
}

function phase(v,next) {
  v.phase = next;
  v.age = 0;
}

function moveCar(s,v,dt) {
  const t = s.tour.traffic, road = v.road;
  v.age += dt;
  const gap = (s.player.x-v.x)*road.dx + (s.player.z-v.z)*road.dz;
  // At the end of a short block, leave enough room for deceleration
  // and the entire stop. Turi can already be on the next pavement.
  if (v.phase === 'approach' && (gap < 6.8 || road.position > road.at - 3.4 ||
      road.end - road.position < 6.8)) {
    phase(v,'brake');
    s.events.push('brake');
  }
  if (v.phase === 'brake') {
    v.brake = true;
    v.speed = speed * unit(1-v.age/braking);
    if (v.age >= braking) {
      phase(v,'exit');
      s.events.push('carDoor');
    }
  } else if (v.phase === 'exit') {
    v.door = smooth(v.age/.4);
    if (v.age >= 1.2) phase(v,'pursuit');
  } else if (v.phase === 'pursuit') {
    v.door = 1-smooth(v.age/.45);
    if (!s.contact.risk && !s.contact.respite && (v.age >= 7 || t.crew.every(a=>a.finished))) phase(v,'return');
  } else if (v.phase === 'return') {
    v.door = smooth(v.age/.4);
    if (v.age >= 3) {
      phase(v,'depart');
      s.events.push('carDoor');
    }
  } else if (v.phase === 'depart') {
    v.door = 1-smooth(v.age/.44);
    v.brake = v.door > 0;
    v.speed = speed * smooth((v.age-.44)/1.5);
  }
  advance(v,dt);
}

// A moving body nudges the player to the nearest side. A parked car
// stops a straight step and allows sliding around a corner. Reproject
// the result on the same street surface, including the height of bridges.
function separate(s,v) {
  if (v.opacity < .3) return;
  const r = v.road, p = s.player;
  const dx = p.x-v.x, dz = p.z-v.z;
  const along = dx*r.dx + dz*r.dz, across = dz*r.dx - dx*r.dz;
  const side = 1.34 - Math.abs(across), end = v.length/2 + .37 - Math.abs(along);
  if (side <= 0 || end <= 0) return;
  const lateral = side <= end || v.speed > .1;
  const sign = lateral ? (across < 0 ? -1 : 1) : (along < 0 ? -1 : 1);
  const nx = sign*(lateral ? -r.dz : r.dx), nz = sign*(lateral ? r.dx : r.dz);
  const depth = lateral ? side : end;
  const pos = walkCity(s.tour.district,p,{x:p.x+nx*depth,z:p.z+nz*depth},s.session?.mode === 'free');
  p.x = pos.x;
  p.z = pos.z;
  s.tour.y = pos.y;
  const speedIn = Math.min(0,p.vx*nx+p.vz*nz);
  p.vx -= speedIn*nx;
  p.vz -= speedIn*nz;
}

export function endTraffic(s) {
  const t = s.tour.traffic;
  if (s.tour.life && t.car) {
    // Finish this pass on the same road, even when the player has changed
    // district. Detach its interaction and crew immediately.
    const v = t.leaving = t.car;
    if (v.kind !== 'lancia') phase(v,'depart');
    v.brake = false;
    v.door = 0;
  }
  t.car = null;
  t.wait = 1.25;
  t.pressed = false;
  t.hit = 0;
  for (const a of t.crew) a.visible = false;
}

export function stepDeparture(t,dt) {
  const v = t.leaving;
  if (!v || !(dt>0)) return;
  v.age += dt;
  v.speed = Math.min(speed,v.speed + 5*dt);
  advance(v,dt);
  if (v.road.position >= v.road.end) t.leaving = null;
}

// Traffic moves in the local frame of the street where it spawned.
export function departureFrame(tour) {
  const {frame} = tour.traffic;
  const offset = toLocal(tour.district,districts[frame]);
  return {...offset,yaw:districts[frame].yaw-districts[tour.district].yaw};
}

export function stepTraffic(s,input,dt) {
  if (!s.tour?.walking || s.outcome || !(dt > 0)) return;
  if (s.session.camera.kind === 'spectator') return stepFoot(s,null,dt);
  const t = s.tour.traffic;
  const stamp = !!input.stamp && !t.pressed;
  t.pressed = !!input.stamp;
  t.hit = Math.max(0,t.hit-dt);
  if (!t.car && !t.leaving && (t.wait -= dt) <= 0) {
    const road = findRoad(s.tour.district,s.player,s.session.camera,t.dedicated);
    t.wait = .6;
    if (road) {
      const kind = t.nextLancia ? 'lancia' : fleet[t.cursor++ % fleet.length];
      t.nextLancia = !t.nextLancia;
      t.frame = s.tour.district;
      t.car = vehicle(kind,road);
      t.arrival++;
      s.events.push('passBy');
    }
  }
  const v = t.car;
  if (v) {
    moveCar(s,v,dt);
    separate(s,v);
    if (stamp && trafficReadings(s)?.canStamp) {
      v.colour++;
      t.hit = .52;
      if (v.colour === 3) {
        t.completed++;
        s.boost = Math.min(15, s.boost + 4);
        s.events.push('encore');
      } else s.events.push('pickup');
    }
    if (v.road.position >= v.road.end) {
      t.car = null;
      t.wait = 1.65;
      t.hit = 0;
    }
  }
  stepFoot(s,t.car?.kind === 'lancia' ? null : t.car,dt);
}
