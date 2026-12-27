export type SnowPoint={x:number;z:number;width:number};
export interface SnowRouteOptions {minWidth?:number;targetLength?:number;minLength?:number;maxPointGap?:number;shoulderMargin?:number;maxDrop?:number;berms?:boolean;humps?:boolean}
export interface SnowRouteInput {id?:string;points:SnowPoint[];passingAudit:unknown}
export interface SnowContact {x:number;y:number;z:number;normalX:number;normalY:number;normalZ:number;tangentX:number;tangentZ:number;slope:number;s:number;lateral:number;width:number}
export interface SnowRouteGeometry {positions:Float32Array;uvs:Float32Array;indices:Uint32Array;surfaceIndexCount?:number}
export interface SnowSledRoute {sourceId:string|null;length:number;berms?:boolean;humps?:readonly number[];stations?:readonly number[];widthAt(s:number):number;sample(s:number,lateral?:number,out?:Partial<SnowContact>):SnowContact;sampleWorld(x:number,z:number,out?:Partial<SnowContact>):SnowContact|null;project(x:number,z:number):{s:number;lateral:number;distance:number}|null;geometry:SnowRouteGeometry;caps:SnowRouteGeometry}
export function selectSnowSledOpenSlice(track:SnowRouteInput,options?:SnowRouteOptions):{points:SnowPoint[];length:number;sourceId:string|null};
export function buildSnowSledRoute(track:SnowRouteInput,groundAt:(x:number,z:number)=>number,options?:SnowRouteOptions):SnowSledRoute;
