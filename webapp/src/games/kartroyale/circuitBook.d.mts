import type {LapTiming, RaceTelemetry} from './raceTelemetry.mjs';
import type {Result} from './renderer';
export interface RecordEntry {place:number;clean:boolean;best:LapTiming|null}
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
