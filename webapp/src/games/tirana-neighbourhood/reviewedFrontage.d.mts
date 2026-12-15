export function reviewedFrontage(
 building:{id:string;h:number;p:readonly number[][];reviewedWall?:number;reviewedElevation?:number;visualLevels?:number},
 edge:{a:readonly number[];length:number},
 rows:ReadonlyArray<{y:number}>
):{u:number;y:number;z:number;w:number;h:number;d:number;color:number}[];
