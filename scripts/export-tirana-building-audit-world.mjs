/** Export archived scene inputs for local building QA; not used in either game. */
import {WORLD as shared} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as standalone} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';

const coverageInputs = (w) => ({
  origin: w.origin,
  buildings: w.buildings.map(({p}) => ({p})),
  roads: w.roads.map(({a, b, w, width, bridge, tunnel}) => ({a, b, w, width, bridge, tunnel})),
});
process.stdout.write(JSON.stringify([shared, standalone].map(coverageInputs)) + '\n');
