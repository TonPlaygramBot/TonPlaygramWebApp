import {reviewFootprint} from '../tirana-city-source/reviewedFootprints.mjs';
import {urbanTrafficGraph} from './urbanRoutingCore.mjs';
import {WORLD as CENTRAL_WORLD} from '../tiranastreets/shared/centralWorld.mjs';
import {NEIGHBOURHOOD} from './data.mjs';
import {extendNeighbourhood} from './worldExtension.mjs';
import {EAST} from '../tirana-east/data.mjs';

// The city and race renderers can coexist in a session. Build the directed
// graph and exact seam aliases once. Game state, height overrides, entrances
// and new landmark arrays remain owned by the individual world modules.
const centre={...CENTRAL_WORLD,buildings:CENTRAL_WORLD.buildings.map(reviewFootprint)};
const WORLD=extendNeighbourhood(extendNeighbourhood(centre,NEIGHBOURHOOD),EAST);
WORLD.graph=urbanTrafficGraph(WORLD.graph);

export function cityBase(){
 const {nodes,edges,directions}=WORLD.graph;
 return {
  ...WORLD,
  roads:WORLD.roads.slice(),
  water:WORLD.water.slice(),
  waterAreas:WORLD.waterAreas.slice(),
  sourceNodeAliases:{...WORLD.sourceNodeAliases},
  regionalCoverage:{...WORLD.regionalCoverage},
  graph:{
   nodes:nodes.map(p=>p.slice()),
   edges:edges.map(edge=>edge.slice()),
   directions:directions.slice()
  }
 };
}
