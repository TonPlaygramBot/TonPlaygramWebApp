import { seats, quadCentre } from './quadSeats.mjs';
import { ambulanceActive, ambulanceBody } from './ambulanceBody.mjs';
import { custodyBayFor, vanPose, supportRange } from './parkedVan.mjs';
import { unavailableOfficer } from './evacuation.mjs';
import { hasRails, localRails, railHit } from './railCollision.mjs';

// All tests run in the march's local frame. A sweep spans exactly one simulation
// tick. Times are fractions of the segment, including contacts at both ends.
/** @typedef {'body'|'shield'|'asphalt'|'metal'|'glass'|'wall'} Material */
/** @typedef {{side:number,height:number,angle:number}} LegHit */
/** @typedef {{t:number,x:number,y:number,z:number,dx:number,dz:number,nx:number,nz:number,material:Material,head?:boolean,leg?:boolean,legHit?:LegHit,target:number|null,vehicle?:number,quad?:number,rider?:number,streetCar?:number,van?:boolean,custody?:boolean,obstacle?:number,drone?:boolean}} Contact */

// Escorts reserve boarding slots while still walking in the open. Keep
// patients, detainees and the medical van doorway out of independent hits.
export function exposedHelper(actor) {
  return actor?.faction==='police' && !actor.knockedOut && !actor.limping && !actor.boarded &&
    (actor.custodyPose?.role==='escort' || !!actor.evac && !actor.boarding);
}

const miss = Infinity;
const epsilon = 1e-9;

// A stationary coordinate either overlaps its slab for the whole tick or
// excludes it completely. This also handles planar panels with zero thickness.
function entry(x, dx, lo, hi) {
  if (Math.abs(dx) < epsilon) return x < lo || x > hi ? miss : 0;
  return ((dx > 0 ? lo : hi) - x) / dx;
}

function exit(x, dx, lo, hi) {
  if (Math.abs(dx) < epsilon) return 1;
  return ((dx > 0 ? hi : lo) - x) / dx;
}

function box(x, y, z, dx, dy, dz, x0, x1, y0, y1, z0, z1, r) {
  const start = Math.max(0, entry(x, dx, x0-r, x1+r), entry(y, dy, y0-r, y1+r), entry(z, dz, z0-r, z1+r));
  if (start > 1) return miss;
  const end = Math.min(1, exit(x, dx, x0-r, x1+r), exit(y, dy, y0-r, y1+r), exit(z, dz, z0-r, z1+r));
  return start <= end + epsilon ? start : miss;
}

// Intersect the horizontal disc and height interval at the same time, including
// vertical movement and an initial overlap. No temporary vectors per character.
function cylinder(x, y, z, dx, dy, dz, height, r, width = .31) {
  let start = Math.max(0, entry(y, dy, -r, height+r));
  let end = Math.min(1, exit(y, dy, -r, height+r));
  if (start > end) return miss;
  const a = dx*dx + dz*dz;
  const c = x*x + z*z - (width+r)**2;
  if (a < epsilon*epsilon) return c <= 0 ? start : miss;
  const b = x*dx + z*dz;
  const det = b*b - a*c;
  if (det < 0) return miss;
  const root = Math.sqrt(det);
  start = Math.max(start, (-b-root) / a);
  end = Math.min(end, (-b+root) / a);
  return start <= end + epsilon ? Math.min(start, 1) : miss;
}

// FNSH rig in its planted stance. The knees sit closer together than the
// boots. Subtract each leg's changing offset along the relative segment
// so a shot through the gap does not hit an invisible full-width torso.
const hip = .75;
function legs(x,y,z,dx,dy,dz,r,facing) {
  const c=Math.cos(facing), sn=Math.sin(facing);
  const across=x*c+z*sn, depth=x*sn-z*c;
  const da=dx*c+dz*sn, dd=dx*sn-dz*c;
  const offset=.205-.09*y, change=-.09*dy;
  const right=cylinder(across-offset,y,depth,da-change,dy,dd,hip,r,.105);
  const left=cylinder(across+offset,y,depth,da+change,dy,dd,hip,r,.105);
  const t=Math.min(right,left);
  if (t===miss) return null;
  // Store the struck trouser leg in the actor frame at contact. By the
  // end of this tick the other leg can have crossed the same world point.
  const side=right<=left ? 1 : -1;
  const radial=across+t*da-side*(offset+t*change);
  return {t,side,height:Math.max(.08,Math.min(hip,y+t*dy)),angle:Math.atan2(radial,depth+t*dd)};
}

function edge(distance, velocity) {
  if (distance < 0 && velocity === 0) return 0;
  if (velocity <= 0 || velocity < distance) return miss;
  return Math.max(0, distance / velocity);
}

// Resolve the rounded cap and shoulders on the same relative segment.
// A shot at head height can still pass beside the helmet.
function cap(x,y,z,dx,dy,dz,r) {
  const c=x*x+y*y+z*z-(.18+r)**2;
  if (c<=0) return 0;
  const a=dx*dx+dy*dy+dz*dz, b=x*dx+y*dy+z*dz;
  const det=b*b-a*c;
  if (b>=0 || det<0 || a<epsilon*epsilon) return miss;
  const t=(-b-Math.sqrt(det))/a;
  return t<=1 ? t : miss;
}

/** @returns {Contact | null} */
function trace(s, from, to, r, authorId, camera = false, stone = false) {
  let head = false, legHit;
  const x = from.x, y = from.y ?? 1, z = from.z;
  const dx = to.x - x, dy = (to.y ?? 1) - y, dz = to.z - z;
  let t = edge(y - r, -dy);
  let material = /** @type {Material} */ ('asphalt');
  let target = /** @type {number|null} */ (null);
  // Inward horizontal normals let a spent chalk piece skip along the face.
  let nx = 0, nz = 0;
  // Free Protest's verges are outside the walking strip. Turi's central
  // ray and token sweeps share the wider boundary, but movement, separation
  // and contact probes retain their normal limits. The camera tests solids.
  const fleet=s.duel?.van;
  const medical=vanPose(fleet), transfer=custodyBayFor(fleet?.district);
  const px=s.player?.x ?? x, pz=s.player?.z ?? z;
  const first=!!fleet && (camera || authorId===-1 && (px-medical.x)**2+(pz-medical.z)**2<supportRange**2);
  const second=!!fleet?.custody && (camera || authorId===-1 && (px-transfer.x)**2+(pz-transfer.z)**2<supportRange**2);
  const left=first && medical.x<0 || second && transfer.x<0, right=first && medical.x>0 || second && transfer.x>0;
  const rails=hasRails(s);
  let rightEdge=right ? 14.5 : 8.7;
  if (rails && authorId===-1) {
    // The seven-metre Kalaja walk crosses the kerb at z=-52.95. Let the
    // aim ray and subsequent throws reach the parked cab in that opening.
    const curb=edge(8.7-r-x,dx);
    if (x>8.7 || curb!==miss && Math.abs(z+dz*curb+52.95)<3.5) rightEdge=17;
  }
  const side = Math.min(edge(rightEdge - r - x, dx), edge((left ? 14.5 : 8.7) - r + x, -dx));
  // The sliding door can straddle the entrance line. Once a token
  // crosses the kerb, allow its full radius to reach that visible pane.
  let entrance=edge(3-r-z,dz);
  if (second && entrance!==miss && (x+dx*entrance)*Math.sign(transfer.x)>8.7)
    entrance=edge(transfer.z+4-r-z,dz);
  const wall = Math.min(side,entrance,edge(72-r+z,-dz));
  if (!camera && wall < t) {
    t = wall; material = 'wall';
    if (wall === side) nx = Math.sign(dx);
    else nz = Math.sign(dz);
  }
  // Opaque scenery, including for line-of-sight and camera probes.
  if (rails) {
    const hit=railHit(localRails,x,y,z,dx,dy,dz,r);
    if (hit && hit.t<t) {
      t=hit.t;
      material='metal';
      nx=hit.nx;
      nz=hit.nz;
    }
  }
  // Parked reinforcement vans share the street collision footprint with
  // CareerMarch.contact. They cannot replace either service vehicle.
  const reserves=s.session?.field?.reserveVans;
  if (reserves && Math.min(z,z+dz)-r< -38) for (const bay of reserves) {
    const ox=x-bay.x, oz=z-bay.z, w=bay.halfWidth, d=bay.halfDepth;
    const hit=box(ox,y,oz,dx,dy,dz,-w,w,0,2.62,-d,d,r);
    if (hit<t) {
      t=hit;
      material='metal';
      const flank=Math.abs(ox+t*dx)>=w+r-epsilon;
      nx=flank ? Math.sign(dx) : 0;
      nz=flank ? 0 : Math.sign(dz);
    }
  }
  const media = s.session?.field?.press.van;
  if (media && Math.max(x, x + dx) + r >= media.x - media.halfWidth) {
    const {x:bx,z:bz,halfWidth:w,halfDepth:d}=media;
    const hit=box(x-bx,y,z-bz,dx,dy,dz,-w,w,0,2.55,-d,d,r);
    if (hit<t) {
      t=hit;
      material='metal';
      const flank=Math.abs(x-bx+t*dx)>=w+r-epsilon;
      nx=flank ? Math.sign(dx) : 0;
      nz=flank ? 0 : Math.sign(dz);
    }
  }
  const panels = s.duel?.walls;
  if (panels) {
    for (const panel of panels) {
      const hit = box(x, y, z, dx, dy, dz, panel.minX, panel.maxX, panel.minY, panel.maxY,
        panel.minZ, panel.maxZ, r);
      if (hit < t) {
        t = hit; material = panel.material;
        const horizontal = x + t*dx <= panel.minX - r + epsilon || x + t*dx >= panel.maxX + r - epsilon;
        nx = horizontal ? Math.sign(dx) : 0;
        nz = horizontal ? 0 : Math.sign(dz);
      }
    }
  }

  // Camera clearance probes also choose the ambulance's own path.
  // The medical vehicle blocks projectiles but has no damage rewards.
  const ambulance=s.session?.field?.ambulance;
  if (!camera && ambulanceActive(ambulance)) {
    const {halfWidth:w,halfDepth:d,height,offset}=ambulanceBody;
    const ox=x-ambulance.x, oz=z-ambulance.z+offset*ambulance.direction;
    const hit=box(ox,y,oz,dx,dy,dz,-w,w,0,height,-d,d,r);
    if (hit<t) {
      t=hit;
      material='metal';
      const sideFace=Math.abs(ox+t*dx)>=w+r-epsilon;
      nx=sideFace ? Math.sign(dx) : 0;
      nz=sideFace ? 0 : Math.sign(dz);
    }
  }

  let obstacle;
  const obstacles=s.duel?.obstacles;
  for (let i=0;obstacles && i<obstacles.length;i++) {
    const obstruction=obstacles[i];
    if (!obstruction.active) continue;
    const ox = x-obstruction.x, oz = z-obstruction.z;
    const hit = box(ox,y,oz,dx,dy,dz,-.725,.725,0,1.4,-.56,.56,r);
    if (hit < t) {
      t = hit;
      material = 'metal';
      obstacle = obstruction.id;
      const side = Math.abs(ox + t*dx) >= .725 + r - epsilon;
      nx = side ? Math.sign(dx) : 0;
      nz = side ? 0 : Math.sign(dz);
    }
  }

  // Rotate the segment into each vehicle's visual frame. Match waterFleet's
  // two body sizes and the atlas region used for the cab window decals.
  let vehicle;
  for (let i = 0; i < s.trucks?.length; i++) {
    const truck = s.trucks[i];
    if (truck.visible === false || truck.offStreet || truck.state === 'refill') continue;
    const c = Math.cos(truck.yaw ?? 0), sn = Math.sin(truck.yaw ?? 0);
    const u = (x-truck.x)*c - (z-truck.z)*sn;
    const v = (x-truck.x)*sn + (z-truck.z)*c;
    const du = dx*c - dz*sn, dv = dx*sn + dz*c;
    const white = truck.model === 'white';
    const length = white ? 3.28 : 3.09;
    const roof = white ? 3.09 : 2.965;
    const hit = box(u, y, v, du, dy, dv, -1.1, 1.1, 0, roof, -length, length, r);
    if (hit >= t) continue;
    t = hit;
    vehicle = i;
    const sideFace = Math.abs(u + t*du) >= 1.1 + r - epsilon;
    nx = sideFace ? c * Math.sign(du) : sn * Math.sign(dv);
    nz = sideFace ? -sn * Math.sign(du) : c * Math.sign(dv);
    const level = y + t*dy;
    material = level > (white ? 1.9 : 1.825) && level < roof-.2 && v + t*dv < (white ? -1.15 : -.7)
      ? 'glass' : 'metal';
  }

  let streetCar;
  const cars=s.session?.field?.streetCars;
  if (cars && (camera || authorId===-1)) for (let i=0;i<cars.length;i++) {
    const q=cars[i], c=Math.cos(q.yaw),sn=Math.sin(q.yaw);
    const u=(x-q.x)*c-(z-q.z)*sn, v=(x-q.x)*sn+(z-q.z)*c;
    const du=dx*c-dz*sn,dv=dx*sn+dz*c;
    const hit=box(u,y,v,du,dy,dv,-q.halfWidth,q.halfWidth,0,q.height,-q.halfDepth,q.halfDepth,r);
    if (hit>=t) continue;
    t=hit;
    streetCar=i;
    material='metal';
    const flank=Math.abs(u+t*du)>=q.halfWidth+r-epsilon;
    nx=flank ? c*Math.sign(du) : sn*Math.sign(dv);
    nz=flank ? -sn*Math.sign(du) : c*Math.sign(dv);
  }

  let van = false, custody = false;
  if (left && Math.min(x,x+dx)-r < -8.7 || right && Math.max(x,x+dx)+r > 8.7) for (let i=0;i<2;i++) {
    if (!(i ? second : first)) continue;
    const {x:bx,z:bz,yaw,halfWidth:w,halfDepth:d,height} = i ? transfer : medical;
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const u = (x-bx)*c - (z-bz)*sn, v = (x-bx)*sn + (z-bz)*c;
    const du = dx*c - dz*sn, dv = dx*sn + dz*c;
    const hit = box(u,y,v,du,dy,dv,-w,w,0,height,-d,d,r);
    if (hit < t) {
      t = hit;
      van = true;
      custody = i===1;
      material = 'metal';
      const sideFace = Math.abs(u+t*du) >= w + r - epsilon;
      nx = sideFace ? c * Math.sign(du) : sn * Math.sign(dv);
      nz = sideFace ? -sn * Math.sign(du) : c * Math.sign(dv);
    }
  }

  // Check the two actual saddle anchors, independently of the metal
  // chassis. Patrol launches and the driver's own clearance probe must
  // not collide with the vehicle they originate from.
  let quad, rider;
  const units=s.session?.config?.career && s.session.field?.supportKarts;
  if (units && (camera || authorId===-1 || authorId!=null && s.duel?.actors[authorId]?.faction==='marcher')) for (let i=0;i<units.length;i++) {
    const k=units[i], c=Math.cos(k.yaw),sn=Math.sin(k.yaw);
    const u=(x-k.x)*c-(z-k.z)*sn-quadCentre, v=(x-k.x)*sn+(z-k.z)*c;
    const du=dx*c-dz*sn, dv=dx*sn+dz*c;
    const base=box(u,y,v,du,dy,dv,-.68,.68,0,.93,-1.04,1.04,r);
    if (base<t) {
      t=base; quad=i; rider=undefined; material='metal';
      const flank=Math.abs(u+t*du)>=.68+r-epsilon;
      nx=flank ? c*Math.sign(du) : sn*Math.sign(dv);
      nz=flank ? -sn*Math.sign(du) : c*Math.sign(dv);
    }
    if (camera || k.disabled || !k.riders) continue;
    for (let j=0;j<k.riders.length;j++) {
      const seat=seats[j];
      const torso=cylinder(u,y-seat.y,v-seat.z,du,dy,dv,.64,r,.236);
      const helmet=cap(u,y-seat.y-.755,v-seat.z,du,dy,dv,r);
      if (Math.min(torso,helmet)>=t) continue;
      t=Math.min(torso,helmet); quad=i; rider=k.riders[j];
      head=helmet<torso; material='body'; nx=nz=0;
    }
  }

  // Single game volume. Its pose and visibility come from the fixed clock.
  let drone=false;
  const flyer=s.duel?.drone;
  if (authorId===-1 && flyer?.active) {
    const hit=box(x-flyer.x,y-flyer.y,z-flyer.z,dx,dy,dz,-.58,.58,-.29,.29,-.58,.58,r);
    if (hit<t) {
      t=hit;
      material='metal';
      drone=true;
      nx=0; nz=0;
    }
  }
  const actors = s.duel?.actors;
  if (actors && authorId !== null) {
    const playerTeam = 'marcher';
    let team = playerTeam;
    if (authorId !== -1) {
      let author = actors[authorId];
      if (author?.id !== authorId) {
        author = undefined;
        for (const actor of actors) if (actor.id === authorId) { author = actor; break; }
      }
      team = author?.faction;
    }
    // The diagonal of the expanded guard rectangle encloses either collider
    // under any rotation. Reject distant actors before the quadratic solve.
    const extent = Math.hypot(.36 + r, .41 + r);
    for (let i = -1; i < actors.length; i++) {
      // A separate contact attempt owns Turi and its initiator until release.
      if (authorId >= 0 && (i === -1 ? s.contact?.risk || s.contact?.respite : actors[i]?.id === s.contact?.ownerId && !exposedHelper(actors[i]))) continue;
      const actor = i === -1 ? s.player : actors[i];
      if (!actor || actor.visible === false || actor.hidden || actor.held || (actor.boarding && !exposedHelper(actor))) continue;
      if (i===-1 && s.session?.field?.player.rescue==='aboard') continue;
      if (i !== -1 && actor.state === 'surrender') continue;
      const id = i === -1 ? -1 : actor.id;
      if (id === authorId || (i === -1 ? playerTeam : actor.faction) === team) continue;
      const state = i === -1 ? s.duel.player : actor.duel;
      // Relative motion catches an actor crossing the segment between ticks.
      const ax = state?.prevX ?? actor.x, az = state?.prevZ ?? actor.z;
      const u = x-ax, v = z-az, du = dx-(actor.x-ax), dv = dz-(actor.z-az);
      if (Math.min(u, u+du) > extent || Math.max(u, u+du) < -extent ||
          Math.min(v, v+dv) > extent || Math.max(v, v+dv) < -extent) continue;

      const levelY = y - (actor.level || 0);
      const down = state?.fall > 0;
      if (!down && !actor.shieldLost && state?.guard > .2 && !unavailableOfficer(actor)) {
        const sn = Math.sin(state.facing), c = Math.cos(state.facing);
        const depth = u*sn - v*c, forward = du*sn - dv*c;
        if (depth > 0 && forward < 0) {
          const level = .77 + .34*state.guard;
          const shield = box(u*c + v*sn, levelY, depth, du*c + dv*sn, dy, forward,
            -.36, .36, level-.57, level+.57, .32, .41, r);
          if (shield < t) { t = shield; material = 'shield'; target = id; head = false; legHit=undefined; nx = -sn; nz = c; }
        }
      }
      const split = stone && !down && actor.faction==='police' && s.session?.mode==='free';
      const base = split && (actor.unit==='fnsh' || s.session?.config?.career) ? hip : 0;
      const body = cylinder(u,levelY-base,v,du,dy,dv,down ? .64 : split ? 1.46-base : 1.79,r);
      const top = split ? cap(u,levelY-1.63,v,du,dy,dv,r) : miss;
      const hit = base && Math.min(levelY,levelY+dy)<=base+r ?
        legs(u,levelY,v,du,dy,dv,r,state?.facing ?? -(actor.yaw || 0)) : null;
      const lower=hit?.t ?? miss;
      if (body < t || top < t || lower < t) {
        t=Math.min(body,top,lower);
        head=top<body && top<lower;
        legHit=hit && lower<body && lower<top ? hit : undefined;
        material='body'; target=id; nx=nz=0;
      }
    }
  }
  if (t === miss) return null;
  const length = Math.hypot(dx, dz);
  return { t, x: x + t*dx, y: y + t*dy, z: z + t*dz, material, target, nx, nz,
    ...(head && material==='body' ? {head:true} : legHit ? {leg:true,legHit} : {}),
    ...(target!==null ? {} : drone ? {drone} : quad!==undefined ? {quad,rider} : custody ? {van,custody} : van ? {van} : streetCar!==undefined ? {streetCar} : vehicle!==undefined ? {vehicle} : obstacle!==undefined ? {obstacle} : {}),
    dx: length ? dx / length : 0, dz: length ? dz / length : 0 };
}

export function sweep(s, from, to, radius = 0, authorId = -1, stone = false) {
  return trace(s, from, to, radius, authorId, false, stone);
}

// Visibility is a point query against the environment. Other actors are
// transient and do not hide the destination of a team interaction.
export function clearPath(s, from, to) {
  return trace(s, from, to, 0, null) === null;
}

// The invisible bounds of a gathering control simulation only. The lens
// can follow Turi beyond them without losing the solid vehicle/panel tests.
export function cameraBlocked(s,from,to,radius) {
  return trace(s,from,to,radius,null,true)!==null;
}

// The Kalaja connector is outside the movement strip. Check the elevated
// water outlet against actual solids on either side of that seam.
export function clearOutlet(s,person,truck) {
  const hit=trace(s,{x:person.x,y:1.25,z:person.z},{x:truck.x,y:2.8,z:truck.z},0,null,true);
  return hit?.vehicle!=null && s.trucks[hit.vehicle]===truck;
}

// A hose can cross the painted verge. The first solid it reaches must
// still be the intended vehicle. Elevated streams clear their own cab.
export function clearHose(s,from,fire,y=1.22) {
  const units=s.session?.field?.supportKarts;
  const height=units?.some(k=>k.fire===fire) ? .75 : 1.42;
  const hit=trace(s,{x:from.x,y,z:from.z},{x:fire.x,y:height,z:fire.z},0,null,true);
  if (hit?.quad!=null) return units[hit.quad].fire===fire;
  if (hit?.streetCar!=null) return s.session.field.streetCars[hit.streetCar].fire===fire;
  if (hit?.vehicle!=null) return s.trucks[hit.vehicle].fire===fire;
  return !!hit?.van && (hit.custody ? s.duel.van.custody : s.duel.van).fire===fire;
}
