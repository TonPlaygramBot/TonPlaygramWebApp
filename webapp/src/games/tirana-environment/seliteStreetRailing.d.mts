import type {WORLD} from '../tiranastreets/shared/world.mjs';
export const SELITE_RAIL_WAY:number;
export const SELITE_RAIL_CENTRE:readonly [number,number];
export const SELITE_RAIL_DEPTH:number;
export function seliteRailingPanels(world:typeof WORLD,blocked?:(x:number,z:number,pad:number)=>boolean):{a:[number,number];b:[number,number];length:number;terminal:boolean}[];
export function selitePanelParts(length:number,terminal:boolean):{x:number;y:number;w:number;h:number;d:number;r:number;tint:number}[];
