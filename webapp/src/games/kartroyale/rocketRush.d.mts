import type {Racer} from './simulation.mjs';
export const RUSH:Readonly<{reload:number;recharge:number;shield:number;perfect:number;bonus:number;goal:number}>;
type RushCue=''|'hit'|'blocked'|'counter';
interface RushStats {shots:number;hits:number;blocks:number;perfects:number;reload:number;recharge:number}
export interface RushState extends RushStats {launchKick:number;perfectWindow:number;shieldHeld:boolean;cueTime:number;lastCue:RushCue}
export interface RushStatus extends RushStats {ready:boolean;armed:boolean;cue:RushCue}
export function equipRush(racers:Racer[]):void;
export function rushStatus(r?:Racer):RushStatus|undefined;
export function rushShot(r:Racer,racers:Racer[],speed:number,life:number):boolean;
export function stepRush(racers:Racer[],dt:number):void;
export function rushBlock(r:Racer):boolean;
