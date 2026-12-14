import type {Track} from './simulation.mjs';
import type {GhostLap,RecordedLap} from './ghostLap.mjs';
import type {Result} from './renderer';
export const timingPreference:string;
export const careerArchive:string;
export function careerGhostKey(track:Track,kart:string):string;
export function readCareerGhost(storage:Storage|undefined,key:string):GhostLap|null;
export interface TimingReport {
  entries:RecordedLap[];
  best:RecordedLap;
  other?:RecordedLap;
  deltas?:number[];
  focus:number|null;
  improved:boolean;
  saved:boolean;
}
export function finishCareerTiming(storage:Storage|undefined,track:Track,kart:string,result:Result):TimingReport|null;
