import type {Track} from './simulation.mjs';
export type NightShowdownStatus='waiting'|'ahead'|'claimed'|'missed';
export type NightShowdownPlan=Readonly<{index:number;count:number;x:number;z:number;yaw:number;fx:number;fz:number;sx:number;sz:number;distance:number}>;
export function planNightShowdown(track:Track):NightShowdownPlan|null;
export function createNightShowdown(plan:NightShowdownPlan|null):{
 readonly status:NightShowdownStatus;
 step(racer?:{lap:number;index:number;x:number;z:number;speed:number;finished?:boolean;retired?:boolean}):number;
};
