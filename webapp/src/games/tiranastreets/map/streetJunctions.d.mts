import type {AtlasPlace,Street,StreetIndex,Road} from '../../tirana-city-source/streetAtlas.mjs';
export type Junction={x:number;z:number;streets:Street[]};
type Roads=(cells:[number,number,number,number])=>readonly Road[];
export function streetJunctions(index:StreetIndex,street:Street,roads:Roads):Junction[];
export function junctionPlace(street:Street,point:Junction):AtlasPlace;
export function junctionSearch(index:StreetIndex,roads:Roads):
  (query:string,anchor:{x:number;z:number})=>{places:AtlasPlace[];hint:string}|null;
