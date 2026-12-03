export type ArterialSite={id:string;buildingId:string;name:string|null;kind:string;food:boolean;x:number;z:number;width:number;yaw:number;street:string;corner:boolean;source:string;hostSource:string|null;placement:string};
export const ARTERIAL_FRONTAGES:ArterialSite[];
export const ARTERIAL_FRONTAGE_HOSTS:Set<string>;
export const ARTERIAL_FRONTAGE_SUMMARY:Record<string,number|string>;
