type Point = readonly number[];
type Road = { a: Point; b: Point; w: number; walk?: boolean; name?: string };
type Cycle = { a: Point; b: Point; way: string; width: number };
export const BOULEVARD_PLANTER_REFERENCE: Readonly<{
  captured: string; panorama: string; locality: string; length: number; depth: number;
  height: number; cycleway: string;
}>;
export function boulevardPlanterPlacements(roads:readonly Road[], cycles:readonly Cycle[],
  blocked?:(x:number,z:number,pad:number)=>boolean):{id:string;x:number;z:number;yaw:number}[];
export function boulevardSquares(roads:readonly Road[], cycles:readonly Cycle[],
  blocked?:(x:number,z:number,pad:number)=>boolean):{id:string;x:number;z:number;yaw:number;square:true}[];
