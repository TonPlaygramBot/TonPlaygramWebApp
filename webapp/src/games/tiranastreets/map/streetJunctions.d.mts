import type {Street,StreetIndex,Road} from '../../tirana-city-source/streetAtlas.mjs';
export type Junction={x:number;z:number;streets:Street[]};
export function streetJunctions(index:StreetIndex,street:Street,roads:(cells:[number,number,number,number])=>readonly Road[]):Junction[];
