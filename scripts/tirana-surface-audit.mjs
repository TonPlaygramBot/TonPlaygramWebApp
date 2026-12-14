// Check every source segment, including unnamed roads. This audit reports
// material assignments before clipping. It never approves a visual survey.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { auditInventory } from './tirana-street-coverage.mjs';
import { asphaltFinish } from '../webapp/src/games/tirana-environment/asphaltWear.mjs';
import { pavementFinish } from '../webapp/src/games/tirana-environment/pavementFinish.mjs';
import { generatedPavingRing } from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';
import { reviewedSurface, streetProjection, streetSurfaceStyle } from '../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';

export function auditSurfaces(world) {
  const { totals } = auditInventory(world);
  const changed = [];
  const byFinish = { asphalt: {}, paths: {}, left: {}, right: {} };
  let plainBefore = 0, plainAfter = 0, rendered = 0;
  for (const source of world.roads) {
    const road = reviewedSurface(source);
    if (road.bridge || road.tunnel || !(road.w > 0)) continue;
    rendered++;
    const base = streetSurfaceStyle(road);
    const actual = road.walk ? pavementFinish(road,base) : asphaltFinish(road,base);
    if (base === 0) plainBefore++;
    if (actual === 0) plainAfter++;
    let upgraded = false;
    function observe(part, before, after) {
      if (after === before) return;
      byFinish[part][after] = (byFinish[part][after] || 0) + 1;
      upgraded = true;
    }
    observe(road.walk ? 'paths' : 'asphalt', base, actual);
    if (!road.walk) {
      const apron = streetSurfaceStyle(road,true);
      const left = pavementFinish(road,apron,false), right = pavementFinish(road,apron,true);
      if (left !== apron || right !== apron) {
        const ring = generatedPavingRing(source);
        const projection = streetProjection(road,apron);
        if (ring && projection) {
          // A reviewed asymmetric donor can omit one or both sides.
          const coords = ring.map(([x,z]) => x*projection.x + z*projection.z + projection.bias);
          if (Math.min(...coords) < -1) observe('left',apron,left);
          if (Math.max(...coords) > 1) observe('right',apron,right);
        }
      }
    }
    if (upgraded) changed.push(source);
  }
  function stats({inputRows,uniqueSegments,distinctStreetLabels,cells}) {
    return {inputRows,uniqueSegments,distinctStreetLabels,cells};
  }
  return {
    inventory: stats(totals),
    groundRows: rendered,
    genericBaseSurfaces: {before:plainBefore, after:plainAfter},
    affected: stats(auditInventory({ roads:changed }).totals),
    byFinish
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { WORLD } = await import('../webapp/src/games/tiranastreets/shared/world.mjs');
  console.log(JSON.stringify(auditSurfaces(WORLD),null,2));
}
