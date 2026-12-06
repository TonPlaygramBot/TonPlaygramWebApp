import type {Racer} from './simulation.mjs';
export function racingPuddleWater(x:number,z:number):number;
export const RACING_PUDDLE_HASH:string;
export const RACING_PUDDLE_MASK:string;
export function racingRearWheelContacts(r:Racer):readonly {x:number;z:number;side:number}[]|null;
