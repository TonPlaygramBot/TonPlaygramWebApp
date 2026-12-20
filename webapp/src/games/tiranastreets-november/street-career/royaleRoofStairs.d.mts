type Point={x:number;y:number;z:number};
type Tread=Point&{w:number;d:number;h:number;ux:number;uz:number;nx:number;nz:number};
export type RoyaleRoofRoute={id:string;buildingId:string;sideRun?:boolean;turn?:Point;start:Point;roof:Point;treads:Tread[];solids:{id:string;baseY:number;minY:number;h:number;p:number[][]}[]};
export function buildRoyaleRoofStairs(world:any,space:any,geometry:{ground:(x:number,z:number)=>number;inside:(x:number,z:number,p:number[][])=>boolean}):RoyaleRoofRoute[];
export const buildResidentialRoofStairs: typeof buildRoyaleRoofStairs;
export const TERRACE_STREETS: readonly {id:string;levels:number;street:string}[];
