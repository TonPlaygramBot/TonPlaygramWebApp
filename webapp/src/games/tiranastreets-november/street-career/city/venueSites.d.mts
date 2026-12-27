export type VenueSite = Readonly<{
  id: string;
  slug: string;
  x: number;
  z: number;
  yaw: number;
  w: number;
  d: number;
  h: number;
}>;
export const WEST_COURT: VenueSite;
export const VENUE_SITES: readonly VenueSite[];
export function venueObstacles(ground:(x:number,z:number)=>number): {
  id:string; fixture:true; baseY:number; h:number; minY:number; p:number[][];
}[];
