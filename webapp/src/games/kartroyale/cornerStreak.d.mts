import type { Racer,Track } from './simulation.mjs';
export type CornerCue={count:number;bonus:number;exit?:"charging"|"ready"|"boost"};
export type CornerReport={best:number;total:number;exits?:number};
export function createCornerStreak(track:Track,exitBoost?:boolean): {
  step(racer:Racer,dt:number):void;
  cue():CornerCue|undefined;
  report():CornerReport;
};
