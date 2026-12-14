// Run in a fresh process for each sample with
// node --expose-gc webapp/scripts/tirana/measureCityLoad.mjs
// Import, decode, assembly and retained JS heap only. WebGL and network excluded.
import {performance} from 'node:perf_hooks';
import {memoryUsage} from 'node:process';

global.gc?.();
const start = performance.now();
const {WORLD: city} = await import('../../src/games/tiranastreets-november/shared/world.mjs');
const first = performance.now();
const {WORLD: racing} = await import('../../src/games/tiranastreets/shared/world.mjs');
const second = performance.now();
global.gc?.();
console.log(JSON.stringify({
  runtime: process.version,
  cityImportMs: Math.round(first - start),
  racingImportMs: Math.round(second - first),
  totalMs: Math.round(second - start),
  retainedHeapMB: global.gc ? Math.round(memoryUsage().heapUsed / 1e6) : null,
  cityRoads: city.roads.length,
  racingRoads: racing.roads.length,
  cityBuildings: city.buildings.length,
  racingBuildings: racing.buildings.length
}));
