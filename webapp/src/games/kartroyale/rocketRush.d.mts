import type {Racer} from './simulation.mjs';
export const RUSH:Readonly<{reload:number;recharge:number;shield:number;perfect:number;bonus:number;goal:number;passWindow:number;passTurbo:number}>;
type RushCue=''|'pass'|'hit'|'blocked'|'counter';
interface RushStats {passes:number;shots:number;rearShots:number;rearHits:number;hits:number;blocks:number;perfects:number;reload:number;recharge:number}
export interface RushState extends RushStats {chase:{id:string;remaining:number;gap:number;held:number;sourceReset:number;targetReset:number;impact:number}|null;aim:''|'front'|'rear';aimTime:number;aimId:string|null;launchKick:number;perfectWindow:number;shieldHeld:boolean;cueTime:number;lastCue:RushCue}
export interface RushStatus extends RushStats {chase:number;ready:boolean;armed:boolean;cue:RushCue}
export function equipRush(racers:Racer[]):void;
export function rushStatus(r?:Racer):RushStatus|undefined;
export function rushShot(r:Racer,racers:Racer[],speed:number,life:number):boolean;
export function stepRush(racers:Racer[],dt:number):void;
export function rushBlock(r:Racer):boolean;

export function rushWindup(slot:number,rear:boolean):number;
export function rushLine(r:Racer,racers:Racer[],speed:number,life:number,rear?:boolean):Racer|null;
export function windUpRush(r:Racer,racers:Racer[],dt:number,speed:number,life:number):''|'front'|'rear';
export function rushApproach(r:Racer,other:Racer):number;
export function markRushPass(r:Racer,target:Racer,length:number):void;
export function stepRushPass(r:Racer,racers:Racer[],length:number,dt:number):void;
export const ROCKET_IMPACT:Readonly<{hitImmunity:number;tumbleDuration:number}>;
export function rushTumbling(r:Racer):boolean;
