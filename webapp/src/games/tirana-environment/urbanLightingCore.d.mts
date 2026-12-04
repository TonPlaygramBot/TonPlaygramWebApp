import type {Road} from './roadSurfaceCore.mjs';
type Building={p:number[][];h:number;minHeight?:number;tags?:Record<string,string>};
export function tiranaLampStyle(name:unknown,x:number,z:number,origin?:number[]):'street-arm'|'lana-boulevard-crown';
export function streetLampPlacements(world:{origin?:number[];buildings?:Building[];roads?:Road[]}):{x:number;z:number;yaw:number;height:number;road:string;style:'street-arm'|'lana-boulevard-crown'}[];
export function largeBuildingAprons(world:{buildings?:Building[]},pad?:number):number[][][];
export function urbanLightLevel(environment:{night?:number;daylight?:number;hour?:number},kind?:string):number;

export function localLampStrength(distance:number):number;

export const URBAN_NIGHT_LAMPS:Readonly<{streetRange:number;streetIntensity:number;shopRange:number;shopIntensity:number}>;
