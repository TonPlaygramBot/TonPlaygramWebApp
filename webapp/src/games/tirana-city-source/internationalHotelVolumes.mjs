import {facadeEdges} from './sourceCore.mjs';

export const INTERNATIONAL_HOTEL_WAY = '236566876';
export const INTERNATIONAL_HOTEL_TOWER_SOLID = INTERNATIONAL_HOTEL_WAY + ':tower';
export const INTERNATIONAL_HOTEL_ROOF = 56;
export const INTERNATIONAL_HOTEL_LANDING = 56.21;
export const INTERNATIONAL_HOTEL_PODIUM = 11.8;
export const INTERNATIONAL_HOTEL_ROOM_LEVELS = 12;

// Reference-fit estimate shared by the Tirana 27 exterior and its support
// surfaces. The tower is inset inside the original street-level footprint.
export function internationalHotelTower(p) {
  const south = facadeEdges(p).filter(e => e.nz > .9).sort((a, b) => b.length - a.length)[0];
  if (!south || south.length < 36) return;
  const x = south.x + south.nz * 9.6 - south.nx * 23.6;
  const z = south.z - south.nx * 9.6 - south.nz * 23.6;
  const width = 34.5, depth = 19;
  const ring = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) => [
    x + south.nz * u * width / 2 + south.nx * v * depth / 2,
    z - south.nx * u * width / 2 + south.nz * v * depth / 2
  ]);
  return {ring,south,centre:{x,z}};
}

/** Replace exactly the old landmark block. Custom fixtures and the shared
 * published WORLD remain intact; existing support and clearance rules apply. */
export function fitInternationalHotelSolids(solids, groundAtBuilding) {
  return solids.flatMap(solid => {
    if (String(solid.id) !== INTERNATIONAL_HOTEL_WAY) return [solid];
    const plan = internationalHotelTower(solid.p);
    if (!plan) return [solid];
    // Use the original footprint's ground datum for both elevations.
    const baseY = solid.baseY ?? groundAtBuilding(solid);
    return [
      {...solid,h:INTERNATIONAL_HOTEL_PODIUM,baseY},
      {...solid,id:INTERNATIONAL_HOTEL_TOWER_SOLID,p:plan.ring,holes:[],polygons:null,
        minY:INTERNATIONAL_HOTEL_PODIUM,minHeight:INTERNATIONAL_HOTEL_PODIUM,
        h:INTERNATIONAL_HOTEL_LANDING,baseY}
    ];
  });
}
