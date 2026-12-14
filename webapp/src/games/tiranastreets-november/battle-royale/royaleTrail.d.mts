import type {StreetSimulation} from '../street-career/StreetSimulation.mjs';
export const STRIDE_METERS:40;
export const SECOND_WIND:35;
type Ring={x:number;z:number;radius:number};
type Partner={x:number;y:number;z:number;health:number};
export type TrailFrame=Readonly<{
 partner?:Readonly<{x:number;z:number;health:number;together:boolean;breakBefore:boolean}>;togetherSeconds?:number;
 time:number;x:number;z:number;outside:boolean;vehicle:boolean;breakBefore:boolean;event:string;
 health:number;ringX:number;ringZ:number;radius:number;distance:number;
}>;
export type RoyaleTrailView={
 meters:number;distance:number;outsideSeconds:number;
 reserve:'charging'|'ready'|'boosted'|'spent';
 frames:readonly TrailFrame[]|null;
};
export class RoyaleTrail{
 constructor(sim:StreetSimulation,zone:Ring,ally?:Partner|null);
 step(sim:StreetSimulation,zone:Ring,time:number,relays:number,finished?:boolean,ally?:Partner|null):void;
 readonly view:RoyaleTrailView;
}
