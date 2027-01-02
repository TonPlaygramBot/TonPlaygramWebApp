import {cellKey} from '../shared/spatialKeys.mjs';
import {withGroundedFootprint} from '../shared/footprintBounds.mjs';
import {StreetImpacts} from './StreetImpacts.mjs';
import {PYRAMID,pyramidWalk} from './pyramidWalk.mjs';
import {planVault} from './wallTraversal.mjs';
import {mappedPerimeterSolids} from '../../tirana-environment/mappedPerimeterPlan.mjs';
import {careerFixtureSolids} from './city/careerFixtureSolids.mjs';
import {careerTreeSolids} from './careerTreeSolids.mjs';
import {royaleFixtureSolids} from './royaleFixtureSolids.mjs';
import {fitInternationalHotelSolids} from '../../tirana-city-source/internationalHotelVolumes.mjs';
import {petroRaisedLandingHeight} from '../../tirana-tabakeve/petroRaisedLanding.mjs';
import {groundHeight,buildingGround,terrainRay} from '../../tirana-east/terrainCore.mjs';
import { detailPostObstacles } from '../../tirana-street-detail/sharedRoadDetails.mjs';
import {shopObstacles} from '../shared/cityPopulation.mjs';
import {vehicleSize} from '../shared/trafficSimulation.mjs';
import {buildResidentialRoofStairs,buildRoyaleRoofStairs} from './royaleRoofStairs.mjs';
import {accessCollisionSolids} from '../shared/buildingAccess.mjs';
import {tabakeveBridgeHeight,tabakeveCurbBlocks} from '../../tirana-tabakeve/quarterCore.mjs';
/** Headless 3D queries over the SAME city footprints as the shared simulation.
 * No scene objects or renderer callbacks can affect a hit or clearance result. */
import {
  collisionSolids,
  WORLD,
  insidePolygon,
  collide
} from '../shared/engine.mjs';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export {direction3} from './direction3.mjs';
export const pointAlong = (a, d, t) => ({
  x: a.x + d.x * t,
  y: a.y + d.y * t,
  z: a.z + d.z * t
});
export function rayBox(a, d, b, max = Infinity) {
  let lo = 0,
    hi = max;
  for (const k of ['x', 'y', 'z']) {
    if (Math.abs(d[k]) < 1e-9) {
      if (a[k] < b.min[k] || a[k] > b.max[k]) return null;
    } else {
      let x = (b.min[k] - a[k]) / d[k],
        y = (b.max[k] - a[k]) / d[k];
      if (x > y) [x, y] = [y, x];
      lo = Math.max(lo, x);
      hi = Math.min(hi, y);
      if (lo > hi) return null;
    }
  }
  return lo;
}
const solidAt = (b, x, z) =>
  insidePolygon(x, z, b.p) &&
  !b.holes?.some(h => insidePolygon(x, z, h));
// A carved entrance can extend beyond the original footprint. Such a hole edge
// is not a wall unless material exists on one of its sides.
const MATERIAL_PROBE = .004;
const SUPPORT_RADIUS = .34;
// Bounds cover the outer ring only. Allow the material probe and a small
// rounding tolerance, without widening the actual foot contact.
const SUPPORT_BOUNDS = SUPPORT_RADIUS + MATERIAL_PROBE + 1e-6;
const edgeHasMaterial=(b,a,c,q)=>{
 const dx=c[0]-a[0],dz=c[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l*MATERIAL_PROBE,nz=dx/l*MATERIAL_PROBE;
 return solidAt(b,q[0]+nx,q[1]+nz)||solidAt(b,q[0]-nx,q[1]-nz);
};
// Check the exterior and cut-outs in place. A tangential contact can support
// a foot, but must still allow a capsule to slide alongside the wall.
function touchesEdge(b, x, z, radius, inclusive) {
  const holes = b.holes;
  const count = holes?.length ?? 0;
  for (let r = -1; r < count; r++) {
    const ring = r < 0 ? b.p : holes[r];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      const dx = c[0] - a[0], dz = c[1] - a[1];
      const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const qx = a[0] + dx * t, qz = a[1] + dz * t;
      const ox = x - qx, oz = z - qz;
      if (Math.abs(ox) > radius || Math.abs(oz) > radius) continue;
      const distance = Math.hypot(ox, oz);
      if ((inclusive ? distance <= radius : distance < radius) &&
          edgeHasMaterial(b, a, c, [qx, qz])) return true;
    }
  }
  return false;
}
const NO_ROYALE_STAIRS = Object.freeze([]);
let cachedHomeStairs, cachedCareerFixtures, cachedCareerTrees;
let cachedRoyaleStairs, cachedFixtures;
export class StreetWorld {
  constructor(
    solids,
    legacyBounds = true,
    mode
  ) {
    const usingStandardWorld = solids === undefined;
    solids ??= accessCollisionSolids([
      ...fitInternationalHotelSolids(collisionSolids,buildingGround),
      ...shopObstacles(),
      ...detailPostObstacles().map((p, i) => ({
        id: 'detail-post:' + i,
        h: p.h,
        minY: p.minY,
        p: [
          [p.x - p.w / 2, p.z - p.d / 2],
          [p.x + p.w / 2, p.z - p.d / 2],
          [p.x + p.w / 2, p.z + p.d / 2],
          [p.x - p.w / 2, p.z + p.d / 2]
        ]
      }))
    ]);
    this.cells = new Map();
    if(mode==='solo')this.impacts=new StreetImpacts(this);
    this.fractures = [];
    this.legacyBounds = legacyBounds;
    this.solids = [];
    // Cars, other modes and custom test worlds keep the original footprint.
    this.pyramid=usingStandardWorld&&mode==='solo'&&solids.some(b=>String(b.id)===PYRAMID.way)
      ? pyramidWalk(WORLD) : undefined;
    for (const b of solids) {
      if(this.pyramid&&String(b.id)===PYRAMID.way)continue;
      this.indexSolid(b);
    }
    if(this.pyramid)for(const b of this.pyramid.solids)this.indexSolid(b);
    // The solo street renderer shows these same clipped spans and stems.
    // Resolve stairs afterwards so their landings also see those obstructions.
    if (usingStandardWorld && (mode==='solo' || mode==='royale-local-3d')) {
      for (const panel of mappedPerimeterSolids(WORLD)) this.indexSolid(panel);
      cachedFixtures ??= Array.from(royaleFixtureSolids());
      for (const stem of cachedFixtures) this.indexSolid(stem);
    }
    if (usingStandardWorld && mode==='solo') {
      cachedCareerTrees ??= Array.from(careerTreeSolids(this.solids));
      for (const trunk of cachedCareerTrees) this.indexSolid(trunk);
      cachedCareerFixtures ??= Array.from(careerFixtureSolids(WORLD));
      for (const fixture of cachedCareerFixtures) this.indexSolid(fixture);
    }
    this.residentialRoofStairs = usingStandardWorld && (mode==='solo'||mode==='royale-local-3d')
      ? (cachedHomeStairs ??= Object.freeze(buildResidentialRoofStairs(WORLD,this,{ground:groundHeight,inside:insidePolygon})))
      : NO_ROYALE_STAIRS;
    // The Duo route search sees both sets in Royale. Only the five shared
    // low-rise approaches are used in Career. Never index a flight twice.
    this.royaleRoofStairs = usingStandardWorld && mode === 'royale-local-3d'
      ? (cachedRoyaleStairs ??= Object.freeze([
          ...buildRoyaleRoofStairs(WORLD,this,{ground:groundHeight,inside:insidePolygon})
            .slice(0,80-this.residentialRoofStairs.length),
          ...this.residentialRoofStairs
        ]))
      : NO_ROYALE_STAIRS;
    for (const route of this.royaleRoofStairs.length ? this.royaleRoofStairs : this.residentialRoofStairs)
      for (const tread of route.solids) this.indexSolid(tread);
  }
  indexSolid(b) {
    const solid = withGroundedFootprint(b);
    this.solids.push(solid);
    this.impacts?.register(solid);
    this.addToCells(solid);
  }
  addToCells(solid) {
    const x0 = Math.floor((solid.minX - 1) / 40), x1 = Math.floor((solid.maxX + 1) / 40);
    const z0 = Math.floor((solid.minZ - 1) / 40), z1 = Math.floor((solid.maxZ + 1) / 40);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const key = cellKey(x, z);
        const row = this.cells.get(key);
        if (row) row.push(solid);
        else this.cells.set(key, [solid]);
      }
    }
  }
  removeFromCells(solid) {
    for(let i=Math.floor((solid.minX-1)/40);i<=Math.floor((solid.maxX+1)/40);i++)
      for(let j=Math.floor((solid.minZ-1)/40);j<=Math.floor((solid.maxZ+1)/40);j++){
        const row=this.cells.get(cellKey(i,j)),k=row?.indexOf(solid);
        if(k>=0)row.splice(k,1);
      }
  }
  // The original polygon may be shared by several Career sessions. Move
  // a private copy and update both the walk and ray grids atomically.
  rollBin(solid,x,z) {
    if(!solid.wheeled)return false;
    const y=groundHeight(x,z)+.065;
    if(!this.clearance({x,z,y},1.285,.925,solid))return false;
    this.removeFromCells(solid);
    const dx=x-(solid.minX+solid.maxX)/2,dz=z-(solid.minZ+solid.maxZ)/2;
    solid.p=solid.p.map(([a,b])=>[a+dx,b+dz]);
    solid.minX+=dx;solid.maxX+=dx;solid.minZ+=dz;solid.maxZ+=dz;
    solid.baseY=solid.minY=y;solid.h=y+1.285;
    this.addToCells(solid);
    return true;
  }
  nearby(x, z) {
    return this.cells.get(cellKey(Math.floor(x / 40), Math.floor(z / 40))) || [];
  }
  fracture(objectId, point, radius) {
    if (this.fractures.length >= 12 || !this.solids.some(b=>!b.fixture && String(b.id)===String(objectId)&&b.h-b.minY>4)) return null;
    if(this.fractures.some(f=>f.objectId===objectId&&Math.hypot(f.x-point.x,f.y-point.y,f.z-point.z)<radius))return null;
    const section={...point,objectId:String(objectId),radius};
    this.fractures.push(section);return section;
  }
  broken(b, x, y, z, margin=0) {
    return this.fractures.some(f=>f.objectId===String(b.id)&&Math.hypot(x-f.x,y-f.y,z-f.z)<f.radius-margin);
  }
  surface(x, z, below = Infinity) {
    let y = groundHeight(x,z)+0.08;
    const stair=this.pyramid?.floor(x,z);
    if(stair!==undefined&&stair<=below)y=Math.max(y,stair);
    const landing=petroRaisedLandingHeight(x,z,y);
    if(landing!==undefined&&landing<=below)y=Math.max(y,landing);
    const bridge=tabakeveBridgeHeight(x,z);if(bridge!==undefined&&bridge<=below)y=Math.max(y,bridge);
    for (const b of this.nearby(x, z)) {
      if (b.fixture || b.pyramidStep || b.h > below || b.h <= y) continue;
      if (x < b.minX - SUPPORT_BOUNDS || x > b.maxX + SUPPORT_BOUNDS ||
          z < b.minZ - SUPPORT_BOUNDS || z > b.maxZ + SUPPORT_BOUNDS) continue;
      if (solidAt(b, x, z) || touchesEdge(b, x, z, SUPPORT_RADIUS, true)) y = Math.max(y, b.h);
    }
    return y;
  }
  clearance(p, height, radius = 0.34, ignore) {
    if(this.pyramid&&p.y<this.pyramid.floor(p.x,p.z)-.001)return false;
    for (const b of this.nearby(p.x, p.z)) {
      if (b===ignore || b.pyramidStep || p.y + height <= b.minY + 0.001 || p.y >= b.h - 0.001) continue;
      // Reject distant fixtures in this 40 m cell before testing every edge.
      if(p.x+radius<b.minX||p.x-radius>b.maxX||p.z+radius<b.minZ||p.z-radius>b.maxZ)continue;
      if(this.broken(b,p.x,p.y+radius,p.z,radius)&&this.broken(b,p.x,p.y+height-radius,p.z,radius))continue;
      if (solidAt(b, p.x, p.z) || touchesEdge(b, p.x, p.z, radius, false)) return false;
    }
    return true;
  }
  move(p, dx, dz, height, step = 0.28, airborne = false) {
    // Axis slides, with a swept capsule approximated by substeps <= half its radius.
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.14));
    let hit = false;
    for (let i = 0; i < n; i++)
      for (const [x, z] of [
        [dx / n, 0],
        [0, dz / n]
      ]) {
        const q = { x: p.x + x, z: p.z + z, y: p.y };
        const bridge=tabakeveBridgeHeight(q.x,q.z);
        const ground=groundHeight(q.x,q.z)+.08;
        const landing=step>0?petroRaisedLandingHeight(q.x,q.z,ground):undefined;
        const stair=step>0&&this.pyramid?this.pyramid.floor(q.x,q.z):-Infinity;
        if(stair>p.y+.001&&!this.pyramid.onFlight(q.x,q.z)){hit=true;continue;}
        const floor=Math.max(ground,stair,landing??-Infinity,bridge!==undefined&&bridge<=p.y+Math.max(step,.14)?bridge:-Infinity);
        if(floor>p.y){if(floor-p.y>Math.max(step,.14)){hit=true;continue;}q.y=floor;}
        else if(step>0&&p.y-floor<.3)q.y=floor;
        if(tabakeveCurbBlocks(p,q,height)){hit=true;continue;}
        if (!this.clearance(q, height)) {
          const top = this.surface(q.x, q.z, p.y + step);
          if (
            top >= p.y &&
            top - p.y <= step &&
            this.clearance({ ...q, y: top }, height)
          )
            q.y = top;
          else {
            hit = true;
            continue;
          }
        }
        p.x = q.x;
        p.z = q.z;
        p.y = q.y;
      }
    if (this.legacyBounds) {
      // Preserve river-bank and city-boundary handling. Ignore the legacy horizontal
      // building correction only where the 3D capsule has valid vertical clearance.
      const q = { x: p.x, z: p.z };
      const bridge=tabakeveBridgeHeight(p.x,p.z),onBridge=bridge!==undefined&&p.y>=bridge-.16;
      if (
        !airborne && !onBridge && collide(q, 0.34, true, this.pyramid ? PYRAMID.way : undefined, this.impacts?.down) &&
        !this.nearby(p.x, p.z).some((b) => solidAt(b, p.x, p.z))
      ) {
        p.x = q.x;
        p.z = q.z;
        hit = true;
      }
      p.x = clamp(p.x, WORLD.bounds[0] + 4, WORLD.bounds[2] - 4);
      p.z = clamp(p.z, WORLD.bounds[1] + 4, WORLD.bounds[3] - 4);
    }
    return hit;
  }
  cast(a, d, max = 100, cars = [], ignoreCar = '') {
    let best = max,
      objectId = '',
      kind = 'air', normal;
    const end = pointAlong(a, d, max),
      seen = new Set();
    // Grid traversal is bounded by the weapon range, not the number of city meshes.
    const crossed = [];
    let cx = Math.floor(a.x / 40),
      cz = Math.floor(a.z / 40),
      at = 0;
    const sx = Math.sign(d.x),
      sz = Math.sign(d.z),
      tx = sx ? Math.abs(40 / d.x) : Infinity,
      tz = sz ? Math.abs(40 / d.z) : Infinity;
    let nx = sx ? ((cx + (sx > 0 ? 1 : 0)) * 40 - a.x) / d.x : Infinity,
      nz = sz ? ((cz + (sz > 0 ? 1 : 0)) * 40 - a.z) / d.z : Infinity;
    for (let limit = 0; at <= max && limit < 512; limit++) {
      const row = this.cells.get(cellKey(cx, cz));
      if (row) crossed.push(row);
      if (nx < nz) {
        at = nx;
        nx += tx;
        cx += sx;
      } else {
        at = nz;
        nz += tz;
        cz += sz;
      }
      if (!Number.isFinite(at)) break;
    }
    for (const cell of crossed)
      for (const b of cell) {
        if (seen.has(b)) continue;
        seen.add(b);
        const t = rayBox(
          a,
          d,
          {
            min: { x: b.minX, y: b.minY, z: b.minZ },
            max: { x: b.maxX, y: b.h, z: b.maxZ }
          },
          best
        );
        if (t === null) continue;
        const candidates = [];
        if (solidAt(b, a.x, a.z) && a.y >= b.minY && a.y <= b.h)
          candidates.push({t:0,normal:undefined});
        if (Math.abs(d.y) > 1e-8)
          for (const y of [b.minY, b.h]) {
            const u = (y - a.y) / d.y;
            if (u >= 0 && u <= best && solidAt(b, a.x + d.x * u, a.z + d.z * u))
              candidates.push({t:u,normal:{x:0,y:y===b.h?1:-1,z:0}});
          }
        for (const ring of [b.p, ...(b.holes || [])])
          for (let i = 0; i < ring.length; i++) {
            const v = ring[i],
              w = ring[(i + 1) % ring.length],
              sx = w[0] - v[0],
              sz = w[1] - v[1],
              cross = d.x * sz - d.z * sx;
            if (Math.abs(cross) < 1e-9) continue;
            const u = ((v[0] - a.x) * sz - (v[1] - a.z) * sx) / cross,
              q = ((v[0] - a.x) * d.z - (v[1] - a.z) * d.x) / cross,
              y = a.y + d.y * u;
            if (
              u >= 0 &&
              u <= best &&
              q >= 0 &&
              q <= 1 &&
              y >= b.minY &&
              y <= b.h && edgeHasMaterial(b,v,w,[a.x+d.x*u,a.z+d.z*u])
            )
            {
              const length=Math.hypot(sx,sz),sign=(sz*d.x-sx*d.z)>0?-1:1;
              candidates.push({t:u,normal:{x:sign*sz/length,y:0,z:-sign*sx/length}});
            }
          }
        const intact=candidates.filter(({t})=>!this.broken(b,a.x+d.x*t,a.y+d.y*t,a.z+d.z*t));
        const nearestHit=intact.reduce((first,next)=>!first||next.t<first.t?next:first,null);
        if (nearestHit && nearestHit.t <= best) {
          best = nearestHit.t;
          normal = nearestHit.normal;
          objectId = String(b.id);
          kind = 'wall';
        }
      }
    // A rotated footprint fits inside this square at every heading.
    // Use live centres in fleet order (including teleports and tie hits).
    // Most camera/body rays are only a few metres long. Reject distant
    // vehicles before sampling the terrain or constructing local ray boxes.
    const minX = Math.min(a.x, end.x), maxX = Math.max(a.x, end.x),
      minZ = Math.min(a.z, end.z), maxZ = Math.max(a.z, end.z);
    for (const car of cars) {
      if (car.id === ignoreCar) continue;
      const size = vehicleSize(car);
      const reach = (size.width + size.length) * .5 + 1e-6;
      if (car.x < minX - reach || car.x > maxX + reach ||
          car.z < minZ - reach || car.z > maxZ + reach) continue;
      const c = Math.cos(car.heading),
        s = Math.sin(car.heading),
        x = a.x - car.x,
        z = a.z - car.z,
        ground = groundHeight(car.x, car.z);
      const t = rayBox(
        { x: x * c - z * s, y: a.y-ground, z: x * s + z * c },
        { x: d.x * c - d.z * s, y: d.y, z: d.x * s + d.z * c },
        {
          min: { x: -size.width/2, y: 0, z: -size.length/2 },
          max: { x: size.width/2, y: car.model==='tirana-bus'?3.5:1.5, z: size.length/2 }
        },
        best
      );
      if (t !== null && t < best) {
        best = t;
        objectId = car.id;
        kind = 'car';
        const p=pointAlong(a,d,t),px=(p.x-car.x)*c-(p.z-car.z)*s,pz=(p.x-car.x)*s+(p.z-car.z)*c;
        const py=p.y-ground,height=car.model==='tirana-bus'?3.5:1.5;
        const faces=[{gap:Math.abs(Math.abs(px)-size.width/2),x:Math.sign(px),y:0,z:0},
          {gap:Math.min(Math.abs(py),Math.abs(py-height)),x:0,y:py>height/2?1:-1,z:0},
          {gap:Math.abs(Math.abs(pz)-size.length/2),x:0,y:0,z:Math.sign(pz)}];
        const face=faces.reduce((a,b)=>a.gap<b.gap?a:b);
        normal={x:face.x*c+face.z*s,y:face.y,z:-face.x*s+face.z*c};
      }
    }
    const terrainHit=terrainRay(a,d,best);
    if(terrainHit!==null&&terrainHit<best){
      best=terrainHit;objectId='ground';kind='ground';
      const p=pointAlong(a,d,best),eps=.2;
      const x=groundHeight(p.x-eps,p.z)-groundHeight(p.x+eps,p.z),z=groundHeight(p.x,p.z-eps)-groundHeight(p.x,p.z+eps),length=Math.hypot(x,2*eps,z);
      normal={x:x/length,y:2*eps/length,z:z/length};
    }
    return { distance: best, point: pointAlong(a, d, best), objectId, kind, normal };
  }
  clear(a, b, cars = [], ignore = '') {
    const v = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z },
      l = Math.hypot(v.x, v.y, v.z);
    if (l < 0.001) return true;
    return (
      this.cast(a, { x: v.x / l, y: v.y / l, z: v.z / l }, l, cars, ignore)
        .distance >=
      l - 0.03
    );
  }
  vault(p, yaw, height) {
    return planVault(this,p,yaw,height)?.landing ?? null;
  }
}
