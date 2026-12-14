export type BankService = {
 id:string; version:number; x:number; z:number; name:string;
 category:'bank'|'atm'|'finance'|'central'|'facility';
 atm?:boolean; street?:string; branch?:string; level?:string; buildingId?:string;
};
export type ServiceMount = {id:string; buildingId:string; x:number; z:number; yaw:number; width:number; offset:number};
export const BANK_SERVICES:readonly BankService[];
export const BANK_MOUNTS:readonly ServiceMount[];
export const ATM_MOUNTS:readonly ServiceMount[];
