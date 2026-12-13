import type {ArterialSite} from './arterialFrontageData.mjs';
import type {StreetModel} from './streetModels.mjs';
export function arterialFrontageModel(site:ArterialSite):StreetModel & {display?:import('./shopWindows.mjs').WindowPlan;trim?:import('./streetModels.mjs').StreetPart[]};
