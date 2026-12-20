import type {FacadeEdge} from './sourceCore.mjs';
export const INTERNATIONAL_HOTEL_WAY:string;
export const INTERNATIONAL_HOTEL_TOWER_SOLID:string;
export const INTERNATIONAL_HOTEL_ROOF:number;
export const INTERNATIONAL_HOTEL_LANDING:number;
export const INTERNATIONAL_HOTEL_PODIUM:number;
export const INTERNATIONAL_HOTEL_ROOM_LEVELS:number;
export function internationalHotelTower(p:number[][]):
  {ring:number[][]; south:FacadeEdge; centre:{x:number;z:number}}|undefined;
export function fitInternationalHotelSolids<T extends {id:string|number;p:number[][];h:number;baseY?:number}>(
  solids:T[], groundAtBuilding:(building:T)=>number
):T[];
