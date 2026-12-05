/** Read-only, offline lower-bound screening. No deck height is inferred from DEM. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { WORLD as streets } from '../src/games/tiranastreets-november/shared/world.mjs';
import { WORLD as racing } from '../src/games/tiranastreets/shared/world.mjs';
import { groundHeight } from '../src/games/tirana-east/terrainCore.mjs';
import { urbanReliefHeight } from '../src/games/tirana-east/urbanReliefCandidate.mjs';
import { isRoadReliefCandidate } from '../src/games/tirana-east/urbanRoadRelief.mjs';

const flags = ['bridge', 'tunnel', 'layer', 'covered', 'ford'];
const point = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const flag = v => ![undefined, null, false, 0, '0', 'no', ''].includes(v);
export const protectedKinds = r => flags.filter(k => flag(r[k]) || flag(r.tags?.[k]));
const valid = r => point(r.a) && point(r.b) && (r.a[0] !== r.b[0] || r.a[1] !== r.b[1]);
const cross = (a, b, c, d) => a * d - b * c;

/** Exclude exact joins, T-junctions, near-parallel and collinear projections.
 * Grade separation cannot be confirmed from overlapping plan geometry. */
export function interiorIntersection(r, s) {
 if (!valid(r) || !valid(s)) return null;
 const [ax,az] = r.a, [bx,bz] = s.a;
 const rx = r.b[0] - ax, rz = r.b[1] - az, sx = s.b[0] - bx, sz = s.b[1] - bz;
 const det = cross(rx, rz, sx, sz);
 if (Math.abs(det) <= 1e-9 * Math.hypot(rx, rz) * Math.hypot(sx, sz)) return null;
 const dx = bx - ax, dz = bz - az;
 const t = cross(dx, dz, sx, sz) / det, u = cross(dx, dz, rx, rz) / det;
 const eps = 1e-8;
 return t > eps && t < 1-eps && u > eps && u < 1-eps ? [ax+t*rx, az+t*rz] : null;
}

const bucketSize = 100;
function* cells(r) {
 for (let i=Math.floor(Math.min(r.a[0],r.b[0])/bucketSize); i<=Math.floor(Math.max(r.a[0],r.b[0])/bucketSize); i++) {
  for (let j=Math.floor(Math.min(r.a[1],r.b[1])/bucketSize); j<=Math.floor(Math.max(r.a[1],r.b[1])/bucketSize); j++) yield i+','+j;
 }
}

export function auditCrossings(world) {
 const buckets = new Map(), protectedRoads = [];
 let eligibleRoads=0, excludedConflictingTags=0;
 world.roads.forEach((r,id) => {
  if (!valid(r) || flag(r.walk) || flag(r.cycle) || flag(r.tags?.walk) || flag(r.tags?.cycle)) return;
  const kinds = protectedKinds(r);
  if (kinds.length) {
   if (isRoadReliefCandidate(r)) excludedConflictingTags++;
   protectedRoads.push({r,kinds});return;
  }
  if (!isRoadReliefCandidate(r)) return;
  eligibleRoads++;
  for (const k of cells(r)) {
   if (!buckets.has(k)) buckets.set(k,[]);
   buckets.get(k).push({r,id});
  }
 });
 const counts={interiorPairs:0,over20cm:0,over1m:0,legacyGroundDeltaMaxM:0};
 const byKind=Object.fromEntries(flags.map(k=>[k,{interiorPairs:0,over20cm:0,over1m:0}]));
 for (const {r,kinds} of protectedRoads) {
  const seen = new Set();
  for (const k of cells(r)) for (const {r:s,id} of buckets.get(k) || []) {
   if (seen.has(id)) continue;
   seen.add(id);
   const p=interiorIntersection(r,s);
   if (!p) continue;
   const delta=Math.abs(urbanReliefHeight(...p)-groundHeight(...p));
   assert.ok(Number.isFinite(delta));
   counts.legacyGroundDeltaMaxM=Math.max(counts.legacyGroundDeltaMaxM,delta);
   for (const out of [counts,...kinds.map(kind=>byKind[kind])]) {
    out.interiorPairs++;
    if(delta>.2)out.over20cm++;
    if(delta>1)out.over1m++;
   }
  }
 }
 counts.legacyGroundDeltaMaxM=+counts.legacyGroundDeltaMaxM.toFixed(3);
 return {eligibleRoads,protectedRoads:protectedRoads.length,excludedConflictingTags,...counts,byKind};
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
 const a=auditCrossings(streets), b=auditCrossings(racing);
 assert.deepEqual(a,b);
 assert.ok(a.interiorPairs>0,'expected protected crossings in pinned geometry');
 console.log(JSON.stringify({streets:a,racing:b,note:'Lower bound of interior centreline segment-pair intersections, not distinct crossings, a connectivity graph, or inferred deck/tunnel heights. Tags may overlap. No physics or visual activation.'},null,2));
 if (process.argv.includes('--require-ready') && (a.interiorPairs || a.excludedConflictingTags)) process.exitCode=1;
}
