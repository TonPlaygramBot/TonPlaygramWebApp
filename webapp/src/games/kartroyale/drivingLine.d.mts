import type {Track,Racer} from './simulation.mjs';
export type LineMode='off'|'corners'|'full';
export type LineCue='follow'|'brake'|'lift';
export type LineStation={at:number;x:number;z:number;lateral:number;limit:number;finishLimit:number;bend:boolean;masked:boolean;yaw:number};
export const MAX_LINE_MARKERS:number;
export function drivingLinePlan(track:Track):{step:number;stations:LineStation[]};
export function markerAction(speed:number,limit:number):LineCue;
export function visitDrivingLine(track:Track,racer:Racer,mode:LineMode,visit:(s:LineStation,ahead:number,action:LineCue,range:number)=>void):LineCue|undefined;
