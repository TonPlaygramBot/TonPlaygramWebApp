import type {Decal} from './roadDetailCore.mjs';
type Segment={a:readonly number[];b:readonly number[]};
type Cycle=Segment & {
  way:string;nodes:readonly (string|number)[];side:number;kind:string;oneway:number;
  width:number;sourceA?:readonly number[];sourceB?:readonly number[];evidence?:string;
};
type Frame={ux:number;uz:number;offset:number;length:number;start:number;end:number};
export function paintDepth(p:Decal):number;
export function cycleBends<C extends Cycle>(segments:readonly C[]):Map<C,Frame>;
export function cycleStrip(s:Cycle,f:Frame,side:-1|0|1,index:number,count:number):Decal & {source:string};
export function cycleShoulders(cycles?:readonly Cycle[]):(road:Segment)=>number;
export function meetEdges(left:Decal|undefined,right:Decal|undefined,turn:number,offset:number,
  blocked:(x:number,z:number,pad:number)=>boolean):boolean;
