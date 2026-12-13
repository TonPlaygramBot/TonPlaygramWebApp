import type {LapTiming, RaceTelemetry} from './raceTelemetry.mjs';
import type {Track,Racer} from './simulation.mjs';
import type {Result} from './renderer';
export interface RecordEntry {place:number;clean:boolean;best:LapTiming|null;pace?:PaceTrace}
export type CircuitBook=Record<string,RecordEntry>;
export interface Score {book:CircuitBook;entry:RecordEntry;previous:LapTiming|null;improved:boolean}
export const bookKey:string;
export function recordId(id:string,wet:boolean):string;
export function readBook(storage?:Storage):CircuitBook;
export function storeBook(book:CircuitBook,storage?:Storage):boolean;
export function legalLap(lap:unknown):boolean;
export function scoreCircuit(book:CircuitBook,result:Result,wet:boolean):Score|undefined;
export function sectorReference(benchmark?:LapTiming|null,laps?:LapTiming[]):LapTiming|undefined|null;
export function liveSplit(timing?:RaceTelemetry,benchmark?:LapTiming|null):{index:number;delta:number}|undefined;
export interface PaceTrace {key:string;time:number;ms:number[]}
export interface PaceGap {delta:number;referenceLap:number}
export function createCircuitPace(track:Track,entry?:RecordEntry):{
  sample(r:Racer,time:number):void;
  readonly live:PaceGap|undefined;
  readonly best:PaceTrace|undefined;
};
export function compareRacePace(laps:LapTiming[],previous?:LapTiming|null):(PaceGap&{lap:number;changes:number[]})|undefined;
export function sessionSectorPlan(laps:LapTiming[]):{
  ideal:number;
  focus?:{sector:number;lap:number;time:number;saving:number};
}|undefined;
