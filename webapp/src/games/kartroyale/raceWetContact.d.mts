import type {Racer} from './simulation.mjs';
export function racingPuddleWater(x:number,z:number):number;
export const RACING_PUDDLE_HASH:string;
export const RACING_PUDDLE_MASK:string;
export interface TyrePatch {x:number;y:number;z:number;side:number;depth:number}
export type ContactMap=ReadonlyMap<string,readonly TyrePatch[]>;
export function racingTyresDown(r:Racer):boolean;
export function racingTyreSlip(r:Racer):number;
export function racingContactDepth(water:number):number;
export function racingSprayEnergy(speed:number,depth:number,slip:number):number;
export function racingRearWheelContacts(r:Racer,sampleWater?:(x:number,z:number)=>number,minSpeed?:number):readonly TyrePatch[]|null;
