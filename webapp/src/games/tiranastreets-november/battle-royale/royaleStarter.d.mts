import type {Player} from '../shared/engine.mjs';
import type {StreetSimulation} from '../street-career/StreetSimulation.mjs';
export const ROYALE_DEFAULT_LOADOUT:readonly string[];
export const ROYALE_LOADOUT_CHOICES:readonly Readonly<{id:string;label:string}>[];
export function validRoyaleLoadout(ids:unknown):boolean;
export function canPickRoyaleItem(ids:readonly string[],slot:number,id:string):boolean;
export function applyRoyaleStarter(player:Player,ids?:readonly string[]):boolean;
export class RoyaleGrenades {
  readonly remaining:number;
  canUse(sim:StreetSimulation):boolean;
  use(sim:StreetSimulation):boolean;
  step(sim:StreetSimulation):void;
}
