import type {Player} from '../shared/engine.mjs';
import type {StreetSimulation} from '../street-career/StreetSimulation.mjs';
export function applyRoyaleStarter(player:Player):boolean;
export class RoyaleGrenades {
  readonly remaining:number;
  canUse(sim:StreetSimulation):boolean;
  use(sim:StreetSimulation):boolean;
  step(sim:StreetSimulation):void;
}
