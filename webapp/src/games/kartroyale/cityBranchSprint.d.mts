import type {Input,Racer} from './legacySimulation.mjs';
import type {DrivingWorld} from './freeRoamCore.mjs';
import type {OpenSprintCourse,createOpenSprintSampler} from './openSprintDrive.mjs';

export type CityBranchId='direct'|'alternate';
export interface CityBranchGate {readonly x:number;readonly z:number;readonly dx:number;readonly dz:number;readonly halfWidth:number;readonly distance:number;readonly route:CityBranchId|null}
type Sampler=ReturnType<typeof createOpenSprintSampler>;
export interface CityBranchPlan {
 readonly courses: Record<CityBranchId,OpenSprintCourse>;
 readonly samplers: Record<CityBranchId,Sampler>;
 readonly fork:Readonly<{x:number;z:number;distance:number}>;
 readonly commonGates:readonly CityBranchGate[];
 readonly variant:Record<CityBranchId,{choice:CityBranchGate;gates:readonly CityBranchGate[];endAt:number}>;
 readonly targets:readonly CityBranchGate[];
 readonly tailLength:number;
}
export interface CityBranchTiming {route:CityBranchId|null;nextGate:number;finished:boolean;finishTime:number|null;progress:number}
export type CityBranchDriver={
 readonly racer:Racer;
 readonly sampler:Sampler;
 samplerFor(route:CityBranchId|null):Sampler;
 readonly timing:CityBranchTiming;
 readonly gates:readonly CityBranchGate[];
 readonly total:number;
 step(input:Input,dt?:number):CityBranchTiming;
};
export const CITY_BRANCH_IDS:readonly CityBranchId[];
export function planCityBranchSprint(routes:Record<CityBranchId,OpenSprintCourse>):CityBranchPlan|null;
export function cityBranchRouteLabel(id:CityBranchId|null):string;
export function initialCityBranchTiming():CityBranchTiming;
export function cityBranchUpcoming(plan:CityBranchPlan,timing:CityBranchTiming):readonly CityBranchGate[];
export function cityBranchGateCount(plan:CityBranchPlan,route:CityBranchId|null):number;
export function stepCityBranchTiming(plan:CityBranchPlan,state:CityBranchTiming,before:{x:number;z:number},after:{x:number;z:number},clock:{elapsed:number;recovered?:boolean}):CityBranchTiming;
export function createCityBranchDriver(plan:CityBranchPlan,drivingWorld:DrivingWorld,options?:{
 id?:string;name?:string;slot?:number;terrainMode?:'regional';
}):CityBranchDriver;
export function cityBranchCollisionRoads<T extends {id?:string;name?:string;bridge?:boolean;a:readonly number[];b:readonly number[]}>(plan:CityBranchPlan,roads:T[]):T[];
export function lastBranchGateDistance(plan:CityBranchPlan,state:CityBranchTiming):number;
