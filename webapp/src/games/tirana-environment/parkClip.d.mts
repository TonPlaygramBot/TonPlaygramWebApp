import type {Road} from './roadSurfaceCore.mjs';
export function parkTrackCuts(track?: {points:readonly (number[]|{x:number;z:number;width?:number})[];width:number}):number[][][];
export function clipParkSurfaces(parkRings: number[][][], cutRings: number[][][], roads?: readonly Road[]): {
  polygons: number[][][][];
  failures: Array<{index: number; message: string}>;
  retries: number;
};
export function ownParkSurfaceGeometry<T>(polygons:number[][][][],make:(polygon:number[][][])=>T,complete:(polygon:number[][][],geometry:T)=>boolean,dispose:(geometry:T)=>void):{parts:T[];failures:Array<{index:number;message:string}>};
