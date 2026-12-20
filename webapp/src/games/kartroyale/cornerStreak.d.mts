import type { Racer,Track } from './simulation.mjs';
export type CornerCue={count:number;bonus:number};
export type CornerReport={best:number;total:number};
export function createCornerStreak(track:Track): {
  step(racer:Racer,dt:number):void;
  cue():CornerCue|undefined;
  report():CornerReport;
};
