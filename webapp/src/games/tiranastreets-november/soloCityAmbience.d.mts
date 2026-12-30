import type {Car, Point} from './shared/engine.mjs';
export const AMBIENCE_INTERVAL:number;
export const AMBIENCE_TRAFFIC_RADIUS:number;
export type AmbientWeather={daylight:number;hour:number;rain:number;strike?:number;flash?:number;storm?:number;bearing?:number};
export function cityAmbience(position:Point,weather:AmbientWeather,vehicles:Iterable<Car>,vehicleId:string|null|undefined,inAircraft:boolean,elevation:number):{cityGain:number;cityCutoff:number;riverGain:number;riverCutoff:number};
