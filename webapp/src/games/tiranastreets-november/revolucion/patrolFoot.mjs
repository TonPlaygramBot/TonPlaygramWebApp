import { pose } from './arcade.mjs';
import { walkingContact } from './contact.mjs';
import { walkCity } from './cityWalk.mjs';
import { recoverOfficer } from './officerCondition.mjs';

const units = /** @type {const} */ (['shqiponjat','operacionalja']);
const gap = (a,b) => Math.hypot(b.x-a.x,b.z-a.z);
const limit = 11;

function ease(value) {
  const n = Math.max(0,Math.min(1,value));
  return n*n*(3-2*n);
}

export function createFoot(dedicated = false) {
  const pair = dedicated ? /** @type {const} */ (['operacionalja','operacionalja']) : units;
  return pair.map((unit, i) => ({
    id:100+i, unit, side:i ? 1 : -1, faction: /** @type {const} */ ('police'),
    x:0,y:0,z:0,vx:0,vz:0,yaw:0,visible:false,
    exit:0, finished:false, stamina:100, resolve:100, morale:80, duel:pose(0)
  }));
}

// Work entirely in the current district. Local forward on all three car
// meshes is -Z; their door pivots share the same passenger-seat offset.
function point(car, x, z) {
  const c = Math.cos(car.yaw), sn = Math.sin(car.yaw);
  return {x:car.x + c*x + sn*z, y:car.y, z:car.z - sn*x + c*z};
}

// Segment vs oriented car body. Check the whole step (including a move
// around a corner), so a dropped frame cannot put feet inside the car.
function blocked(car, a, b, margin = .29) {
  const c = Math.cos(car.yaw), sn = Math.sin(car.yaw);
  const ax = a.x-car.x, az = a.z-car.z, dx = b.x-a.x, dz = b.z-a.z;
  let lo = 0, hi = 1;
  function slab(pos, delta, radius) {
    if (Math.abs(delta)<1e-8) return Math.abs(pos) <= radius;
    const start = (-radius-pos)/delta, end = (radius-pos)/delta;
    lo = Math.max(lo,Math.min(start,end));
    hi = Math.min(hi,Math.max(start,end));
    return lo <= hi;
  }
  return slab(c*ax-sn*az,c*dx-sn*dz,.97+margin) &&
    slab(sn*ax+c*az,sn*dx+c*dz,(car.kind==='van' ? 2.5 : 2.25)+margin);
}

// At most two corners are needed around a stationary rectangle. Reject
// corners outside the pavement instead of routing through a wall.
function route(district, car, a, goal) {
  if (!blocked(car,a,goal)) return {next:goal,length:gap(a,goal)};
  const corners = [];
  const z = car.kind==='van' ? 2.97 : 2.72;
  for (const x of [-1.44,1.44]) for (const end of [-z,z]) {
    const corner = point(car,x,end);
    if (gap(corner,walkCity(district,corner,corner,car.road?.mapped)) < .01) corners.push(corner);
  }
  let next = null, length = Infinity;
  for (const first of corners) {
    if (gap(a,first)<1e-5 || blocked(car,a,first)) continue;
    for (const last of corners) {
      if (blocked(car,first,last) || blocked(car,last,goal)) continue;
      const total = gap(a,first)+gap(first,last)+gap(last,goal);
      if (total < length) { next = first; length = total; }
    }
  }
  return {next,length};
}

function seated(a, car, amount, returning, dt) {
  const previous = a.visible;
  a.visible = !returning || amount > 0;
  a.exit = amount;
  const p = point(car,a.side*(.46+1.12*amount),-.45);
  a.vx = previous ? (p.x-a.x)/dt : 0;
  a.vz = previous ? (p.z-a.z)/dt : 0;
  a.x = p.x;
  a.z = p.z;
  a.y = p.y;
  a.yaw = car.yaw + (returning ? 1 : -1)*a.side*Math.PI*.5*ease(amount/.6);
  a.duel.facing = -a.yaw;
}

function keepApart(p, other, distance, side) {
  const d = gap(p,other);
  if (d >= distance) return;
  const scale = (distance-d)/(d || 1);
  p.x += (d ? p.x-other.x : side)*scale;
  p.z += (p.z-other.z)*scale;
}

function follow(s, car, a, partner, door, dt) {
  const district = s.tour.district;
  const returning = car.phase==='return';
  const home = returning || a.finished;
  // A completed resistance keeps the pose visible for the release blend.
  const rest = !returning && (a.finished && s.contact.respite > 0 || a.duel.stun || a.duel.fall);
  const goal = home ? door : s.player;
  const {next,length} = route(district,car,a,goal);
  a.vx = a.vz = 0;
  if (!next || rest) return;
  const speed = returning ? Math.min(7.35,length/Math.max(dt,2.25-car.age)) : home ? 3.8 : 5.15;
  const distance = Math.min(speed*dt, Math.max(0,length-(home ? 0 : .98)));
  const step = Math.min(1,distance/Math.max(.0001,gap(a,next)));
  const p = {x:a.x+(next.x-a.x)*step,z:a.z+(next.z-a.z)*step};
  if (partner.visible) keepApart(p,partner,.81,a.side);
  if (!home) keepApart(p,s.player,.8,a.side);
  // A player running straight at the actor cannot propel it across the
  // road in one tick. Clamp the separation correction as well as the run.
  const ratio = Math.min(1,Math.max(speed,4)*dt/Math.max(.0001,gap(a,p)));
  const moved = walkCity(district,a,{x:a.x+(p.x-a.x)*ratio,z:a.z+(p.z-a.z)*ratio},car.road?.mapped);
  if (blocked(car,a,moved) || (!home && gap(car,moved)>limit)) return;
  a.vx = (moved.x-a.x)/dt;
  a.vz = (moved.z-a.z)/dt;
  a.x = moved.x;
  a.z = moved.z;
  a.y = moved.y;
  if (Math.hypot(a.vx,a.vz)>.06) {
    const turn = Math.atan2(-a.vx,-a.vz)-a.yaw;
    a.yaw += Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-13*dt));
  }
  a.duel.facing = -a.yaw;
}

// Only the traffic clock chooses the car phase. No real-time callbacks
// survive a pause, a district change or a restart.
export function stepFoot(s, car, dt) {
  if (!s.tour?.walking || s.outcome || !(dt > 0)) return;
  const crew = s.tour.traffic.crew;
  const pursuing = car?.phase === 'pursuit';
  const clear = !car || (!pursuing && car.phase !== 'exit' && car.phase !== 'return');
  const end = pursuing && (gap(car,s.player)>limit+2 || car.age>=7 && !s.contact.risk);
  let candidate = null, nearest = 1.5;
  for (let i=0;i<crew.length;i++) {
    const a = crew[i];
    a.duel.reach = 0;
    // The walking crew bypasses finishArcade. Share the officer clock
    // through return and loading, without restarting the same encounter.
    const withdrawing = a.duel.withdraw > 0;
    if (withdrawing || a.duel.rejoin > 0) {
      a.stamina = a.duel.stamina;
      a.morale = a.duel.morale;
      recoverOfficer(a,dt);
      a.duel.stamina = a.stamina;
      a.duel.morale = a.morale;
      a.duel.panelRest = Math.max(0,a.duel.panelRest-dt);
    }
    if (clear) {
      a.visible = a.finished = false;
      a.exit = a.vx = a.vz = 0;
      if (!withdrawing) a.duel.stamina = a.stamina = 100;
      continue;
    }
    const door = point(car,1.58*a.side,-.45);
    if (car.phase==='exit' || pursuing && !a.visible && !a.finished) {
      if (car.phase==='exit' && (car.age<.4 || car.door<.8)) {
        a.visible = a.finished = false;
        continue;
      }
      // The parked vehicle may be next to a kerb on only one side.
      a.finished = gap(door,walkCity(s.tour.district,door,door,car.road?.mapped))>.01;
      if (a.finished) { a.visible=false; continue; }
      seated(a,car,pursuing ? 1 : ease((car.age-.4)/.8),false,dt);
      if (!pursuing) continue;
    }
    if (!a.visible) continue;
    // The phase switch can consume the final exit tick at low frame rates.
    if (pursuing) a.exit = 1;
    if (end || withdrawing || a.duel.painted || a.duel.stamina <= 8) a.finished = true;
    if (!pursuing && car.age>=2.3 && (a.exit<1 || gap(a,door)<.1)) {
      seated(a,car,1-ease((car.age-2.3)/.7),true,dt);
      continue;
    }
    follow(s,car,a,crew[1-i],door,dt);
    if (!pursuing || a.finished || (s.contact.ownerId>=0 && s.contact.ownerId!==a.id)) continue;
    const d = gap(a,s.player);
    if (d > nearest || blocked(car,a,s.player,0)) continue;
    const mid = {x:(a.x+s.player.x)*.5,z:(a.z+s.player.z)*.5};
    if (gap(mid,walkCity(s.tour.district,mid,mid,car.road?.mapped))>.01) continue;
    nearest = d;
    candidate = a;
  }
  walkingContact(s,candidate,dt);
  if (s.contact.respite > 0 && crew.some(a=>a.id===s.contact.releasedId)) {
    for (const a of crew) a.finished = true;
  }
}
