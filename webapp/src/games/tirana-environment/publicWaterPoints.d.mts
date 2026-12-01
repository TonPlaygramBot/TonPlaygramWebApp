export const WATER_POINT_PAD:number;
export function mappedPublicWaterPoints(blocked?:(x:number,z:number,pad:number)=>boolean):{id:string;source:string;x:number;z:number;refill:boolean}[];
