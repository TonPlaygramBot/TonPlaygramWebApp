export function reviewedFrontage(
 building:{id:string;h:number;p:readonly number[][];reviewedWall?:number;reviewedElevation?:number|readonly number[];visualLevels?:number},
 edge:{a:readonly number[];length:number},
 rows:ReadonlyArray<{y:number}>,
 reviewedPaintResponse?:boolean
):{u:number;y:number;z:number;w:number;h:number;d:number;color:number;tilt?:number;recess?:number;bay?:number;keepPanes?:number;surface?:1|2|3|4|5|6}[];
