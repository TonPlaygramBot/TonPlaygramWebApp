import {spatialIndex, distance} from '../../src/games/tirana-city-completion/placementCore.mjs';

// The radius covers the ground hardware (UrbanLighting's pedestal reaches
// 153 mm). Keeping the whole base clear also covers its narrower collider.
export const PEDESTAL = .19;
const streetLevel = r => !r.bridge && !r.tunnel && Number(r.layer ?? r.tags?.layer ?? 0) === 0;
const pointBounds = ({x,z,r}) => [x-r,z-r,x+r,z+r];

export function streetFixtureClearance(roads, details, fixtures, trees, stops, benches) {
  const paths = [];
  for (const road of roads) {
    if ((road.walk || road.cycle) && streetLevel(road) && road.w>0) {
      paths.push({a:road.a,b:road.b,r:road.w/2});
    }
  }
  for (const lane of [...details.cycles,...(details.sideTracks??[])]) {
    if (streetLevel(lane) && lane.width>0) paths.push({a:lane.a,b:lane.b,r:lane.width/2});
  }
  const pathsNear = spatialIndex(paths, ({a,b,r}) => [
    Math.min(a[0],b[0])-r,Math.min(a[1],b[1])-r,Math.max(a[0],b[0])+r,Math.max(a[1],b[1])+r
  ],32);

  // Reserve the crossing ends on the adjoining pavement as well as paint.
  // 1.9 m is half the game's 3.8 m paving extension, not a surveyed width.
  const kerb = 1.9;
  const crossingsNear = spatialIndex(details.crossingZones, c => {
    const r = c.length+c.half+kerb;
    return [c.x-r,c.z-r,c.x+r,c.z+r];
  },32);
  const fixed = [];
  for (const p of fixtures) {
    if (p.kind==='street_lamp') continue;
    const r = p.kind==='waste_container' ? .93 : p.kind==='litter_bin' ? .46 : p.kind==='direction' ? .8 : .13;
    fixed.push({x:p.x,z:p.z,r});
  }
  for (const {x,z,crown} of trees) fixed.push({x,z,r:Math.max(.19,crown*.045)});
  for (const {x,z,shelter,bench,r} of stops) fixed.push({x,z,r:r ?? (shelter ? 2.21 : bench ? 1.39 : .18)});
  for (const [,x,z,,width] of benches) fixed.push({x,z,r:Math.hypot(width/200,.42)});
  for (const rows of [details.junctionNames,details.streetNames,details.urbanSigns,details.guideSigns]) {
    for (const [,x,z] of rows) fixed.push({x,z,r:rows===details.guideSigns ? 1 : .15});
  }
  const fixedNear = spatialIndex(fixed,pointBounds,32);

  // Compute offline. Never nudge a source node to a guessed opening.
  return ({x,z},r) => {
    const p = [x,z];
    for (const path of pathsNear(x,z,r)) {
      if (distance(p,path.a,path.b)<r+path.r) return 'path';
    }
    for (const c of crossingsNear(x,z,r)) {
      const dx=x-c.x,dz=z-c.z;
      if (Math.abs(dx*c.dx+dz*c.dz)<c.length+kerb+r &&
          Math.abs(dx*c.dz-dz*c.dx)<c.half+r) return 'crossing';
    }
    for (const other of fixedNear(x,z,r)) {
      if (Math.hypot(x-other.x,z-other.z)<r+other.r) return 'fixture';
    }
  };
}

// The active light and the decorative kit can have the same OSM identity.
// Give each accepted node one visual owner, independently of camera range.
export function resolveLampOwners(candidates, fixtures, conflict) {
  const lamps=[], litIds=new Set(), decorativeIds=new Set();
  for (const lamp of candidates) {
    if (lamp.sourceNodeId==null || conflict(lamp,PEDESTAL)) continue;
    litIds.add('node/'+lamp.sourceNodeId);
    lamps.push(lamp);
  }
  const decorative=[];
  for (const p of fixtures) {
    if (p.kind!=='street_lamp' || litIds.has(p.id) || conflict(p,.19)) continue;
    decorativeIds.add(p.id);
    decorative.push(p);
  }
  const nearby = spatialIndex(decorative,p=>[p.x,p.z,p.x,p.z],32);
  for (const lamp of candidates) {
    if (lamp.sourceNodeId!=null || conflict(lamp,lamp.style==='lana-boulevard-crown'?.23:PEDESTAL)) continue;
    // The standard 17 m estimate suppression applies to the remaining
    // mapped poles too, even where only the static kit is available.
    if (nearby(lamp.x,lamp.z,17).some(p=>Math.hypot(lamp.x-p.x,lamp.z-p.z)<17)) continue;
    lamps.push(lamp);
  }
  return {lamps,litIds,decorativeIds};
}
