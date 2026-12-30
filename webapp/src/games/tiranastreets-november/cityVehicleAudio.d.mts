export type VehicleVoiceKind = 'off' | 'pedal' | 'electric' | 'motorbike' | 'combustion';
export function cityVehicleVoice(car?: {speed?:number; burning?: boolean; destroyed?: boolean; bikeType?: string; model?: string; roadVariant?: string; collectionVehicle?: string}, weight?:number):
  {kind: VehicleVoiceKind; hz:number; gain:number; cutoff:number};
export function cityVehicleMix(car: {speed?:number; slip?:number}|undefined, kind: VehicleVoiceKind, rain?: number):
  {wave: 'sine' | 'triangle' | 'sawtooth'; body:number; rollGain:number; rollCutoff:number};
export function closestAudibleResponse<T extends {x:number;z:number;responding?:boolean;responsePhase?:string;burning?:boolean;destroyed?:boolean;health?:number}>(
  point:{x:number;z:number}, units:Iterable<T>, maxDistance?:number
): {unit:T;distance:number}|null;
