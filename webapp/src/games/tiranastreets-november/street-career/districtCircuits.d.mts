import type {Bill,CircuitJob,CircuitId,DispatchStats,DispatchTask,Stop} from './districtDispatch.mjs';
export type CircuitPlan={
  order:readonly string[];metres:number;rushArrival:number;finish:number
};
export type Circuit={
  shortestTrip:CircuitPlan;express:CircuitPlan;
  id:CircuitId;label:string;parcel:string;mode:'walk'|'drive';depot:string;urgent:string;
  order:readonly string[];rushLimit:number;limit:number;metres:number;base:number;rush:number
};
export const DISTRICT_CIRCUITS:readonly Circuit[];
export function circuitStop(id:string):Stop;
export function normalizeCircuitRecords(raw:unknown):DispatchStats['records'];
export function normalizeCircuitJob(job:unknown):CircuitJob|null;
export function beginCircuit(id:string,expressFirst?:boolean):CircuitJob|null;
export function circuitBill(data:DispatchStats,circuit:Circuit):Bill;
export function chooseCircuitStop(job:CircuitJob,next:string):boolean;
export function circuitChoices(job:CircuitJob):{stop:Stop;split?:number;leg:number|null;delta:number|null}[];
export function circuitTask(data:DispatchStats,job:CircuitJob,point:Stop):Omit<DispatchTask,'available'>;
export function recordCircuit(data:DispatchStats,job:CircuitJob,task:DispatchTask,onTime:boolean,clean:boolean):unknown;
