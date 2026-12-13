export type TaxiRank = {id:string; point:[number,number]; x:number; z:number; yaw:number; street:string; bay?:[number,number]};
export const TAXI_RANKS: readonly TaxiRank[];
