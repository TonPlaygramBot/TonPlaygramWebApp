type Point = [number,number];
export type CathedralProfile = 'scroll' | 'dark-picket' | 'gold-picket';
export type CathedralRun = {id:string;profile:CathedralProfile;a:Point;b:Point};
export type CathedralPanel = {id:string;profile:CathedralProfile;start:Point;end:Point;center:Point;width:number};
export const CATHEDRAL_RAIL_RUNS: CathedralRun[];
export const CATHEDRAL_RAIL_RADIUS: number;
export function splitCathedralRailRun(run:CathedralRun,exclude?:(x:number,z:number,pad:number)=>boolean,clear?:(a:Point,b:Point,pad:number)=>boolean):CathedralPanel[];
