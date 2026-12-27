import { hasRails, localRails, railHit } from './railCollision.mjs';

// Ambient bins share the fixed campaign clock, never the rendering clock.
// One off-centre row leaves an uninterrupted central path and a second
// passage beside it even at the narrowest vehicle bay (x = ±6.05).
/** @typedef {{id:number,x:number,z:number,age:number,life:number,warn:number,active:boolean,fixture?:string}} StreetObstacle */
const first = 3, warn = 2, life = 12, cooldown = 9;
const halfWidth = 1.45 / 2, halfDepth = 1.12 / 2, body = .39;
const width = halfWidth + body, depth = halfDepth + body;
const epsilon = 1e-8;
const rowWarning = 'Tym në anë të rrugës · Kalo në qendër';
const warning = 'Smoke ahead · Go around the bin';
const close = (a,b,r) => (a.x-b.x)**2 + (a.z-b.z)**2 < r*r;

// The drone's footprint includes the rotated blades. Bin sites always
// have open pavement on the side facing the centre of the street.
export function landingOffset(x,z,bin) {
  const margin=halfWidth+1.2;
  if (Math.abs(x-bin.x)>=margin || Math.abs(z-bin.z)>=halfDepth+1.2) return 0;
  return bin.x-Math.sign(bin.x)*(margin+.01)-x;
}

function gathering(s) {
  return s.tour && !s.tour.walking && !s.outcome && !s.session.config.practice &&
    (s.session.mode === 'free' || s.session.mode === 'sandbox');
}

function retire(s) {
  s.duel.obstacles.length = 0;
  if (s.notice === warning || s.notice === rowWarning) {
    s.notice = '';
    s.noticeTime = 0;
  }
}

export function resetObstacles(s) {
  retire(s);
  s.duel.obstacleClock = s.duel.obstacleWave = 0;
}

// The objective moves with the crowd. Retire an obstruction if the
// painted circle or a newly repositioned ball station needs this space.
function reserved(s,b) {
  const {target,item} = s.session;
  const d=s.duel.drone;
  if (d && d.flight!=='hover' && landingOffset(d.dropX+d.drift,d.z,b)) return true;
  return close(b,target,4.1) || close(b,item.pad,2.55) ||
    item.phase === 'loose' && close(b,item.ball,1.75);
}

function available(s,b) {
  const mist=s.starMist;
  // Leave a body-width aisle between a bin and the rail. Try the next
  // candidate in the usual seeded order, including for a three-bin row.
  if (hasRails(s) && railHit(localRails,b.x,1,b.z,0,0,0,halfDepth+2*body)) return false;
  return !reserved(s,b) && !close(b,s.player,2.25) && !close(b,s.cheer,2.5) &&
    !s.gearPickups.some(p=>close(b,p,2.35)) && !close(b,mist.glove,2.35) &&
    !mist.stars.some(p=>close(b,p,2.85));
}

function site(s,id) {
  if (s.session.config.career) {
    // Only warn about an existing bin on the player's block. A missing or
    // obstructed site skips this wave, including during a crowd surge.
    const bin = s.duel.mappedBins.find(p=>close(p,s.player,16) &&
      close(p,s.session.director.focus,22) && available(s,p));
    return bin ? [{...bin,id,age:0,life,warn,active:false}] : [];
  }
  // Independent of the director's random stream and camera direction.
  const seed = Math.imul(s.session.config.seed ^ Math.imul(id,0x9e3779b1),0x85ebca6b) >>> 0;
  const lateral = 3.35 + (seed & 255) / 640;
  const offset = [-.95, -5.4, -8.6, 4.7, -12];
  const row=id>1 && s.session.mode==='free' &&
    (s.session.tension>=70 || s.session.director.event==='clash');
  let best=[];
  for (const shift of offset) {
    const z = Math.max(-64, Math.min(-7, s.session.director.focus.z + shift));
    for (const sign of [1,-1]) {
      const x = lateral * sign * (seed >>> 31 ? 1 : -1);
      const b = {id,x,z,age:0,life,warn,active:false};
      if (!available(s,b)) continue;
      if (!row) return [b];
      const items=[b];
      for (const delta of [-2,2]) {
        const other={...b,id:-(id*2+(delta>0 ? 1 : 0)),z:z+delta};
        if (other.z>=-66 && other.z<=-6 && available(s,other)) items.push(other);
      }
      if (items.length===3) return items;
      if (items.length>best.length) best=items;
    }
  }
  return best;
}

// Blend a short detour into the existing velocity. The ordinary AI still
// owns the destination and resumes its route without an extra state reset.
function steer(a,b,dt) {
  const dx = a.x-b.x, dz = a.z-b.z, r2 = dx*dx + dz*dz;
  if (r2 >= 2.9**2 || a.state === 'stumble' || a.state === 'recover' ||
      a.duel?.fall || a.duel?.stun || a.duel?.reach || a.duel?.action) return;
  const goal = a.duel?.brain?.moving ? a.duel.brain : a.goal;
  const gx = goal.x-a.x, gz = goal.z-a.z;
  const r = Math.sqrt(r2), nx = r ? dx/r : a.id % 2 ? 1 : -1, nz = r ? dz/r : 0;
  // Only turn walkers whose remaining path crosses the footprint. A
  // character already on the warning mark also gets time to step clear.
  const forward = -(gx*nx+gz*nz), side = gz*nx-gx*nz;
  if (r > 1.7 && (forward <= 0 || forward < r - 1.7 ||
      side*side*r2 > 1.7**2*(gx*gx+gz*gz))) return;
  const turn = (Math.sign(side) || (a.id % 2 ? 1 : -1)) * (forward > 0 ? 2.2 : 0);
  const away = Math.max(0,Math.min(2.1,(1.98-r)*3.8));
  const blend = 1-Math.exp(-18 * Math.min(1,2.9-r) * dt);
  a.vx += (away*nx-turn*nz-a.vx)*blend;
  a.vz += (away*nz+turn*nx-a.vz)*blend;
}

export function updateObstacles(s,dt) {
  if (!(dt > 0) || s.paused) return;
  const d = s.duel;
  if (!gathering(s)) {
    if (d.obstacleClock || d.obstacles.length) resetObstacles(s);
    return;
  }
  d.obstacleClock += dt;
  const due = first + d.obstacleWave * (life+cooldown);
  if (d.obstacleClock + epsilon >= due) {
    // Later busy gatherings may have a short, single-curb row.
    // Each footprint must independently clear objectives and pickups.
    const items=site(s,++d.obstacleWave);
    if (items.length) {
      d.obstacles.push(...items);
      if (!s.noticeTime) {
        s.notice = d.obstacles.length>1 ? rowWarning : warning;
        s.noticeTime = warn;
      }
    }
  }
  const b = d.obstacles[0];
  if (!b) return;
  const age = d.obstacleClock - (first + (b.id-1)*(life+cooldown));
  if (age+epsilon>=life) return retire(s);
  for (let i=d.obstacles.length-1;i>=0;i--) {
    const item=d.obstacles[i];
    item.age=Math.max(0,age);
    const activate=!item.active && age+epsilon>=warn;
    // Never turn a warning underneath Turi into a solid collider.
    if (reserved(s,item) || activate && Math.abs(s.player.x-item.x)<width+.1 &&
        Math.abs(s.player.z-item.z)<depth+.1) {
      if (!i) return retire(s);
      d.obstacles.splice(i,1);
      continue;
    }
    if (activate) {
      item.active=true;
      item.age=Math.max(item.age,warn);
    }
    for (const a of d.actors) steer(a,item,dt);
  }
}

// Minimum translation against the body-expanded box, retaining tangential
// velocity. Project after crowd separation so it cannot undo a contact.
function separate(a,b) {
  const dx = a.x-b.x, dz = a.z-b.z;
  const overlapX = width-Math.abs(dx), overlapZ = depth-Math.abs(dz);
  if (overlapX <= 0 || overlapZ <= 0) return;
  if (overlapX < overlapZ) {
    const sign = dx < 0 ? -1 : 1;
    a.x = b.x+sign*(width+epsilon);
    if (a.vx*sign < 0) a.vx = 0;
  } else {
    const sign = dz < 0 ? -1 : 1;
    a.z = b.z+sign*(depth+epsilon);
    if (a.vz*sign < 0) a.vz = 0;
  }
}

export function resolveObstacles(s,dt) {
  const b = s.duel.obstacles[0];
  if (!b || !(dt > 0) || s.paused) return;
  if (!gathering(s) || reserved(s,b)) return retire(s);
  if (!b.active) return;
  for (let i=s.duel.obstacles.length-1;i>=0;i--) {
    const item=s.duel.obstacles[i];
    if (i && reserved(s,item)) {
      s.duel.obstacles.splice(i,1);
      continue;
    }
    separate(s.player,item);
    for (const a of s.duel.actors) separate(a,item);
  }
}
