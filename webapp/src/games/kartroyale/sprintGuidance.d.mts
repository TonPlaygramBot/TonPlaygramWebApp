import type {CityBranchPlan,CityBranchDriver,CityBranchId} from './cityBranchSprint.mjs';
import type {LineCue,LineMode,LineStation} from './drivingLine.mjs';
import type {RouteCue} from './raceNavigation.mjs';
import type {Racer} from './simulation.mjs';

type SprintStation=Pick<LineStation,'at'|'x'|'z'|'yaw'|'limit'|'bend'>;
export type SprintGuide={
 cue:RouteCue;
 line?:{at:number;end:number;stations:readonly SprintStation[]};
};
export function sprintGuidance(plan:CityBranchPlan,driver:CityBranchDriver):SprintGuide|null;
export type SprintChoice={route:CityBranchId;label:string;rotation:number;metres:number};
export function sprintSplit(plan:CityBranchPlan,driver:CityBranchDriver,cue?:RouteCue):
 {forkDistance:number;choices:SprintChoice[]}|undefined;
export function visitSprintLine(guide:SprintGuide|null,racer:Racer,mode:LineMode,
 visit:(station:SprintStation,ahead:number,action:LineCue,range:number)=>void):LineCue|undefined;
