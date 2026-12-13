import type { Car, Player, Point } from '../shared/engine.mjs';
type Stop = Point & { id:string; name:string };
export type DispatchKind='local'|'priority';
export type DispatchStats={
  completed:number;sequence:number;streak:number;clean:number;earnings:number;last:number;
  active:null|{kind:DispatchKind;stops:string[];stage:number;time:number;condition:number;reversed:boolean;network?:boolean};
};
type Bill={label:string;seconds:number;base:number;intact:number;onTime:number;loyalty:number;total:number};
export type DispatchReceipt={
  paid:number;earned:number;bill:Bill;onTime:boolean;intact:boolean;
  from:string;via:string;to:string;seconds:number;condition:number;until:number
};
export type DispatchTask={
  name:string;location:string;detail:string;point:Stop;followStopId:string;
  bill:Bill;remaining:number;condition:number;stage:number;next:string;available:number;nextWalk:number;nextDrive:number;
};
export const DISPATCH_STOPS:readonly Stop[];
export function normalizeDispatch(raw:unknown):DispatchStats;
type Legs={first:number;last:number;total:number;alternate:number};
export function dispatchPlan(job:NonNullable<DispatchStats['active']>):{
  pickup:string;first:string;last:string;walk:Legs;drive:Legs
};
export function dispatchOffers(stats:DispatchStats,player:Point):Array<Bill&{
  kind:DispatchKind;metres:number;pickup:Stop;a:Stop;b:Stop;stops:string[]
}>;
export class DistrictDispatch {
  constructor(raw?:unknown);
  data:DispatchStats;
  receipt:DispatchReceipt|null;
  readonly level:string;
  readonly active:DispatchStats['active'];
  readonly target:Stop|null;
  readonly targetId:string;
  restore(raw:unknown):void;
  clearReadings():void;
  task():DispatchTask|undefined;
  start(kind:DispatchKind,player:Point):boolean;
  cancel():boolean;
  swap():boolean;
  tick(dt:number,player:Player,car?:Car):void;
  visit(id:string,player:Player,elapsed?:number):string;
}
export type DispatchCommand=DispatchKind|'cancel'|'swap'|'track';
