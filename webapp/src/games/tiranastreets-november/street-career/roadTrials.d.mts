import type {Player,Point} from '../shared/engine.mjs';
export type TrialId='pyramid'|'toptani';
export type TrialCommand=TrialId|'cancel'|'track'|'ghost';
export type TrialGate=Point&{name:string;radius:number};
export type TrialCourse={
  id:TrialId;name:string;metres:number;gold:number;silver:number;gates:readonly TrialGate[];
};
export type TrialRecords=Partial<Record<TrialId,{runs:number;splits:number[]}>>;
export type TrialRun={course:TrialCourse;stage:number;time:number;splits:number[];carId:string|null};
export type TrialResult={course:TrialCourse;splits:number[];previous?:number[];improved:boolean;until:number};
export const ROAD_TRIALS:readonly TrialCourse[];
export function trialMedal(course:TrialCourse,ms:number):'Gold'|'Silver'|'Bronze';
export function normalizeRoadRecords(raw:unknown):TrialRecords;
export class RoadTrials {
  constructor(records?:unknown);
  restore(records?:unknown):void;
  records:TrialRecords;
  active:TrialRun|null;
  result:TrialResult|null;
  readonly target:TrialGate|undefined;
  readonly showGhost:boolean;
  toggleGhost():void;
  sessionLap(id:TrialId):import('./trialGhost.mjs').SessionLap|undefined;
  ghostPose():import('./trialGhost.mjs').GhostPose|null;
  start(id:TrialId):boolean;
  cancel():boolean;
  task():{name:string;detail:string;point:TrialGate&{id:string};followStopId:string}|undefined;
  tick(dt:number,player:Player,elapsed:number):'start'|'reset'|'split'|'finish'|undefined;
}
