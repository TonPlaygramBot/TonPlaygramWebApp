import type {Input,Racer} from './legacySimulation.mjs';
import type {DrivingWorld} from './freeRoamCore.mjs';

export interface OpenSprintCourse {
  path: readonly {a:readonly [number,number];b:readonly [number,number];width:number;length:number}[];
  minWidth:number;
}
export interface OpenSprintSample {
  x:number;z:number;yaw:number;width:number;index:number;distance:number;
}
export interface OpenSprintTiming {nextGate:number;finished:boolean;finishTime:number|null}
export function createOpenSprintSampler(course:OpenSprintCourse):Readonly<{
  length:number;
  sample(metres:number):OpenSprintSample;
  project(x:number,z:number,from:number,to:number,roadOnly?:boolean):number;
}>;
export function createOpenSprintDriver(course:OpenSprintCourse,world:DrivingWorld,options?:{
  id?:string;
  name?:string;
  gateSpacing?:number;
  terrainMode?:'regional';
}):{
  sampler:ReturnType<typeof createOpenSprintSampler>;
  gates:readonly Readonly<{x:number;z:number;dx:number;dz:number;halfWidth:number;distance:number}>[];
  racer:Racer;
  readonly timing:OpenSprintTiming;
  step(input:Input,dt?:number):OpenSprintTiming;
};
