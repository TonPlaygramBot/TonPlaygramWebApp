import type {Frame} from './renderer';
import type {Racer,Track} from './simulation.mjs';
export type RouteCue={
  kind:'corner'|'wrong'|'off'|'gate'|'sector'|'fork'|'finish'|'rejoin';
  label:string;metres?:number;direction?:'left'|'right';lift?:boolean;brake?:boolean;rotation?:number;
};
export function circuitNotes(track:Track):{turns:{at:number;change:number}[];gates:number[]};
export function recoveryWait(racer?:Pick<Racer,'recoveryAt'>,time?:number):number;
export function isFinalLap(track:Track,lap:number):boolean;
export function routeCue(frame:Frame|null):RouteCue|null;
