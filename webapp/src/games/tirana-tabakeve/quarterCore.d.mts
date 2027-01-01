export const QUARTER_BOUNDS:readonly number[];
export const QUARTER_ROADS:RegExp;
export const BRIDGE:{x:number;z:number;yaw:number;length:number;width:number;rise:number;source:string};
export const BRIDGE_DECK_SEGMENTS:number;
export const BRIDGE_ENTRY:number;
export const BRIDGE_CURB:Readonly<{inset:number;width:number;height:number;endGap:number}>;
export function bridgeDeckSections():number[];
export function tabakeveCurbBlocks(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},height:number,radius?:number):boolean;
export function bridgeDeckHeight(along:number):number;
export function tabakeveBridgeHeight(x:number,z:number):number|undefined;
export function inQuarter(x:number,z:number):boolean;
export function selectQuarterBuildings(world:any,excluded?:Set<string>,institutions?:any[]):any[];
export function generateQuarterTrees(roads:any[],paths:any[],existing:any[],safe:(x:number,z:number)=>boolean):any[];
export function wallPoint(edge:any,u:number,offset?:number):{x:number;z:number};
export function roofAnchor(b:any):{x:number;z:number}|null;
/** Returns the original records, in order, whose current host shell height still matches. */
export function currentQuarterFacadeBuildings<T extends {id:string;h:number}>(records:readonly T[],buildings:readonly {id:string;h:number}[]):T[];
export function quarterFacadeParts(b:any,ownsLejLaj?:boolean):{x:number;z:number;y:number;w:number;h:number;d:number;color:number;yaw:number;model:string;buildingId:string}[];
