import type {Road} from './roadSurfaceCore.mjs';
type Frame={profile:1|2;x:number;z:number;left:boolean;right:boolean;origin:number[]|null};
type Position={count:number;getX(i:number):number;getZ(i:number):number};
export function grassMedian(road:Road,right?:boolean):boolean;
export function pavementFinish(road:Road,base:number,right?:boolean):number;
export function pavementFrame(road:Road):Frame|undefined;
export function alignPavement(frame:Frame|undefined,projection:{x:number;z:number;bias:number}|undefined,position:Position,uv:{setXY(i:number,x:number,y:number):unknown},styles:Uint8Array,repeat:number):void;
export const PAVEMENT_FINISH_GLSL:string;
