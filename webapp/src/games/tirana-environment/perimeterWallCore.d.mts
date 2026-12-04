import type {WORLD} from '../tiranastreets/shared/world.mjs';
import type {WallRow} from './mappedPerimeterWallData.mjs';
export const WALL_CELL:number;
export type WallPanel={id:number;edgeIndex:number;a:[number,number];b:[number,number];x:number;z:number;len:number;height:number;depth:number;style:WallRow[8];surveyedHeight:boolean};
export function buildWallCells(rows:readonly WallRow[],world:Pick<typeof WORLD,'roads'|'buildings'|'water'>,excluded?:(x:number,z:number,pad:number)=>boolean,options?:{preclipped?:boolean}):Map<string,WallPanel[]>;
export function wallVisibleKeys(x:number,z:number,distance:number):string[];
