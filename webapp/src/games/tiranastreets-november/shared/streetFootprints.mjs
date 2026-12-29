import { footprintIndex } from '../../tirana-city-source/footprintIndex.mjs';
import { WORLD } from './world.mjs';

// Both street clearance and building entrances use the same mapped shells.
// Keep the original 2 m safety margin. Each caller still checks exact polygons.
let cityIndex;
export function streetFootprints(buildings = WORLD.buildings) {
  if (buildings !== WORLD.buildings) return footprintIndex(buildings, 80, 2);
  return cityIndex ??= footprintIndex(buildings, 80, 2);
}
