import type {StreetSimulation} from '../street-career/StreetSimulation.mjs';
export const STRIDE_METERS:40;
export const SECOND_WIND:35;
type Ring={x:number;z:number;radius:number};
export type TrailFrame=Readonly<{
 time:number;x:number;z:number;outside:boolean;vehicle:boolean;breakBefore:boolean;event:string;
 health:number;ringX:number;ringZ:number;radius:number;distance:number;
}>;
export type RoyaleTrailView={
 meters:number;distance:number;outsideSeconds:number;
 reserve:'charging'|'ready'|'boosted'|'spent';
 frames:readonly TrailFrame[]|null;
};
export class RoyaleTrail{
 constructor(sim:StreetSimulation,zone:Ring);
 step(sim:StreetSimulation,zone:Ring,time:number,relays:number,finished?:boolean):void;
 readonly view:RoyaleTrailView;
}
