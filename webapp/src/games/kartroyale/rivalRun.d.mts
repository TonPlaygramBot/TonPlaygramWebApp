import type {Racer} from './legacySimulation.mjs';
export interface RivalRunStatus {
  passes:number;
  target?:string;
  secured:number;
  cue?:string;
}
export interface RivalRunReport {
  passes:number;
  medal:'bronze'|'silver'|'gold'|null;
}
export interface RivalRun {
  step(player:Racer|undefined,racers:Racer[],dt:number):number;
  status():RivalRunStatus;
  report(finished:boolean,position:number):RivalRunReport;
}
export function createRivalRun(length:number):RivalRun;
