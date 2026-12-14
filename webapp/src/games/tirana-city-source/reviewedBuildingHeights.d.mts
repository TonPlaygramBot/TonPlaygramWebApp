export const REVIEWED_BUILDING_HEIGHTS:Readonly<Record<string,{
 previous:number;anchor:[number,number];vertices:number;version:number;levels:number;
 method:'levels'|'name';label:string;evidence:string;
}>>;
export function reviewedBuildingHeight<T extends {id:string|number;h:number}>(building:T):T;
