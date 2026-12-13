import type {WaterPath} from './riverGeometry';
export type LanaOutlet={way:string;span:number;t:number;x:number;z:number;side:number;yaw:number};
export function lanaOutfalls(paths:readonly WaterPath[],roads:readonly {a:number[];b:number[];w:number;bridge?:boolean;tunnel?:boolean}[]):LanaOutlet[];
