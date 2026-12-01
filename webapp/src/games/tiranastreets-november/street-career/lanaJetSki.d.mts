import type {StreetSimulation} from './StreetSimulation.mjs';
export type LanaDock={id:string;index:number;along:number;homeX:number;homeZ:number;x:number;z:number;heading:number};
export type LanaCraft={dock:LanaDock;x:number;z:number;heading:number;speed:number;roll:number};
export const LANA_JET_SKI_DOCKS:readonly LanaDock[];
export const LANA_SKI_Y:number;
export class LanaJetSki{
 constructor(sim:StreetSimulation);
 current:LanaCraft|null;
 boardable(dock:LanaDock):boolean;
 board(id:string):boolean;
 landing():null|LanaDock&{y:number};
 exitReason():string;
 exit():boolean;
 returnToBank():boolean;
 step(dt:number):void;
 returnRoute():{x:number;z:number}[];
}
