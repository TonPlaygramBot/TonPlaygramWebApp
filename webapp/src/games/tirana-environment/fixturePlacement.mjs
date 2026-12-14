import {hiddenInfillTrees, hiddenLampNodes, hiddenLampPositions, hiddenStreetObjects} from './streetFixtureExclusions.mjs';

// Game metres to the same centimetre precision as the underlying street
// dataset. The offline checks never change coordinates or add new sites.
export const siteKey = p => Math.round(p.x*100)+','+Math.round(p.z*100);
export const keepLight = p => p.sourceNodeId == null
  ? !hiddenLampPositions.has(siteKey(p)) : !hiddenLampNodes.has('node/'+p.sourceNodeId);
export const keepStreetObject = p => !hiddenStreetObjects.has(p.name+'@'+siteKey(p));
export const keepInferredTree = p => !hiddenInfillTrees.has(p.id);
export const keepLampCollider = p => p.kind!=='street_lamp' || !hiddenLampNodes.has(p.id);
