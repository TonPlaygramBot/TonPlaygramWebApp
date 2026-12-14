import type { Car, Player, Point } from '../shared/engine.mjs';
export type Stop = Point & { id:string; name:string };
export type DispatchKind='local'|'priority';
export type CircuitId='avenue'|'market'|'crosscity'|'eastside'|'northwest'|'south';
type Job={stops:string[];stage:number;time:number;condition:number};
export type CircuitJob=Job&{kind:'circuit';circuit:CircuitId;splits:number[]};
export type StandardJob=Job&{kind:DispatchKind;reversed:boolean;network?:boolean};
export type DispatchStats={
  completed:number;sequence:number;streak:number;clean:number;earnings:number;last:number;
  records:Partial<Record<CircuitId,{runs:number;medal:number;bestMs:number}>>;
  active:null|StandardJob|CircuitJob;
};
export type Bill={label:string;seconds:number;base:number;intact:number;onTime:number;loyalty:number;total:number;rush?:number};
export type DispatchReceipt={
  paid:number;earned:number;bill:Bill;onTime:boolean;intact:boolean;
  from:string;via:string;to:string;seconds:number;condition:number;until:number;
  circuit?:{id:CircuitId;label:string;rush:'earned'|'missed';medal:number;personalBest:boolean;
    elapsedMs:number;stamps:{name:string;time:number}[]}
};
export type DispatchTask={
  name:string;location:string;detail:string;point:Stop;followStopId:string;
  bill:Bill;remaining:number;condition:number;stage:number;next:string;available:number;nextWalk:number;nextDrive:number;
  circuit?:{id:CircuitId;label:string;mode:'drive'|'walk';drops:number;back:boolean;
    urgent:string;rush:'earned'|'missed'|'open';rushRemaining:number};
};
export const DISPATCH_STOPS:readonly Stop[];
export function normalizeDispatch(raw:unknown):DispatchStats;
type Legs={first:number;last:number;total:number;alternate:number};
export function dispatchPlan(job:StandardJob):{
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
  start(kind:string,player:Point):boolean;
  chooseNext(id:string):boolean;
  cancel():boolean;
  swap():boolean;
  tick(dt:number,player:Player,car?:Car):void;
  visit(id:string,player:Player,elapsed?:number):string;
}
export type DispatchCommand=DispatchKind|'cancel'|'swap'|'track'|`express:${CircuitId}`|`circuit:${CircuitId}`|`next:${string}`;
