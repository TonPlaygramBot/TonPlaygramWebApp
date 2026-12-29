import type {Fixture} from './data.mjs';
export function shardBins(roads:readonly {id?:string;name:string;a:readonly number[];b:readonly number[];walk?:boolean;bridge?:boolean;tunnel?:boolean}[],ground:(x:number,z:number)=>number):Fixture[];
