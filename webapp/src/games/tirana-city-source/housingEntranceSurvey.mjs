// Offline projection of the existing apartment bays onto local street data.
// Keep the WORLD-wide road, fence and footprint indexes out of the render loop.
import { ENTRANCE_REVIEW_HOLDS, partitionFacadeRows } from './housingFacadeReview.mjs';
import { WORLD } from '../tiranastreets/shared/world.mjs';
import { AGED_HOUSING } from './housingRegistry.mjs';
import { facadeEdges, segmentDistance } from './sourceCore.mjs';
import { bounds, inside, nearestPoint, spatialIndex } from '../tirana-city-completion/placementCore.mjs';
import { allowsFacadeAirConditioner } from './shopfrontClimate.mjs';
import { ARTERIAL_FRONTAGE_HOSTS } from '../tirana-street-life/arterialFrontageData.mjs';
import { ADDITIONAL_COMMERCIAL_FRONTAGES } from '../tirana-street-life/additionalCommercialFrontages.mjs';
import { REVIEWED_MYSLYM_FRONTAGE_HOSTS } from '../tirana-street-life/reviewedMyslymFronts.mjs';
import { isReviewedOneWall } from '../tirana-street-life/reviewedPetroFrontage.mjs';
import { ECONOMY_RESIDENCE_IDS } from '../tiranastreets/street-career/cityEconomyDefinitions.mjs';
import { CLIPPED_WALL_PANELS } from '../tirana-environment/clippedPerimeterWallData.mjs';
import { ORDINARY_BOUNDARY_PANELS } from '../tirana-environment/mappedOrdinaryBoundaryData.mjs';
import { RESIDENTIAL_AREA_BOUNDARY_PANELS } from '../tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import { resolveNativeLandmarks } from '../tirana-landmarks/nativeLocations.mjs';

const segmentBounds = r => bounds([r.a,r.b]);

export function housingEntranceSurvey() {
  const streets = spatialIndex(WORLD.roads.filter(r => !r.bridge && !r.tunnel),segmentBounds,32);
  const buildings = spatialIndex(WORLD.buildings,b => bounds(b.p),32);
  const fences = spatialIndex([...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS]
    .map(([, ,x,z,x2,z2]) => ({a:[x,z],b:[x2,z2]})),segmentBounds,32);
  const exclude = new Set([...ECONOMY_RESIDENCE_IDS, ...REVIEWED_MYSLYM_FRONTAGE_HOSTS, ...ARTERIAL_FRONTAGE_HOSTS,
    ...ADDITIONAL_COMMERCIAL_FRONTAGES.map(s => String(s.buildingId)),
    ...resolveNativeLandmarks(WORLD).landmarks.map(l => String(l.buildingId))]);
  const entries = [];
  for (const b of AGED_HOUSING) {
    const id = String(b.id);
    if (exclude.has(id) || !allowsFacadeAirConditioner(b,0)) continue;
    const bays = [];
    for (const [edge,e] of facadeEdges(b.p).entries()) {
      const count = Math.floor(e.length/3.4);
      if (count < 2 || isReviewedOneWall(id,e)) continue;
      for (let column=0; column<count; column++) {
        const u = (column+.5)*e.length/count;
        const x = e.a[0]+e.ux*u, z = e.a[1]+e.uz*u;
        const roads = streets(x,z,21);
        if (roads.some(r => segmentDistance(x,z,r.a,r.b) < r.w/2+1.5)) continue;
        let street, best = Infinity;
        for (const r of roads) {
          if (r.walk || !r.name) continue;
          const [rx,rz] = nearestPoint([x,z],r.a,r.b);
          const dx = rx-x, dz = rz-z, d = Math.hypot(dx,dz);
          const gap = d - r.w/2;
          if (gap > 12 || gap >= best || dx*e.nx+dz*e.nz < .91*d) continue;
          street = r.name;
          best = gap;
        }
        if (!street) continue;
        const walls = fences(x,z,15), neighbours = buildings(x,z,15);
        // Reject a shared wall, courtyard, or fenced approach even when a
        // named road lies just behind another wing of this same building.
        let blocked = false;
        for (let d=.2; d<best; d+=.45) {
          const px=x+e.nx*d, pz=z+e.nz*d;
          if (walls.some(w=>segmentDistance(px,pz,w.a,w.b)<1.35) ||
              neighbours.some(n=>[-1.25,0,1.25].some(v=>inside(px+v*e.ux,pz+v*e.uz,n.p)))) {
            blocked=true;
            break;
          }
        }
        if (!blocked) bays.push({id,edge,column,x,z,street,yaw:e.yaw,score:best+.35*Math.abs(u-e.length/2)});
      }
    }
    bays.sort((a,b)=>a.score-b.score);
    if (!bays.length) continue;
    const door=bays[0];
    const grilles=bays.filter(v=>v.edge===door.edge && Math.abs(v.column-door.column)===1).map(v=>v.column);
    entries.push({...door,grilles});
  }
  return entries;
}

export const entranceRows = sites => sites.map(({id,edge,column,grilles})=>[id,edge,column,...grilles]);

// The survey remains complete; explicit pending reviews remain outside the existing visual catalog.
export const entranceRowsForBake = sites => partitionFacadeRows(entranceRows(sites), ENTRANCE_REVIEW_HOLDS);

export function housingEntranceSource() {
  return [
    '// Projected by housingEntranceSurvey.mjs onto existing apartment window bays.',
    '// © OpenStreetMap contributors, ODbL. The particular doors are artistic estimates.',
    '// Each tuple identifies the host, façade edge, door column and adjacent grilles.',
    'export const entranceSites: [string, number, number, ...number[]][] = [',
    ...entranceRowsForBake(housingEntranceSurvey()).bakeable.map(row => '  '+JSON.stringify(row)+','),
    '];',
    '',
    'export const apartmentDoors = new Map(entranceSites.map(([id,edge,column,...grilles])=>[id,{edge,column,grilles}]));',
    ''
  ].join('\n');
}
