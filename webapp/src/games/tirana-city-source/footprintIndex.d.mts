export function footprintIndex<B extends {p:number[][]}>(buildings:B[],size?:number,padding?:number):(x:number,z:number)=>B[];
export const STREET_CELL:80;
export function streetBuildingGrid<B extends {p:number[][]}>(buildings:B[]):(x:number,z:number)=>readonly B[];
