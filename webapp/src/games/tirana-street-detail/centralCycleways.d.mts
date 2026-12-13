import type {Decal} from './roadDetailCore.mjs';
export type CyclePath={way:string;box:number[];twoWay:boolean};
export type CycleContext={readonly roads:Function;readonly buildings:Function;readonly crossings:Function};
type Planned={positions:number[];uv:number[];kerbs:{x:number;y:number;z:number;yaw:number;length:number}[];skipped:number;tiles:number};
export function detailedPath(s:{kind:string;surface?:string;way:string}):boolean;
export function reconcileCycling(segments:readonly unknown[]):unknown[];
export function cyclePaths(segments:readonly unknown[]):CyclePath[];
export function cycleContext(world:object,paths:CyclePath[],paint:readonly Decal[]):Generator<void,CycleContext>;
export function buildCyclePath(path:CyclePath,context:CycleContext,blocked?:((x:number,z:number,pad:number)=>boolean),roadY?:number):Generator<void,Planned>;
