export type ClubDoor = Readonly<{
  id:string; building:string; x:number; z:number; yaw:number;
  nx:number; nz:number; routeX:number; routeZ:number;
}>;
export const CLUB_DOORS: Readonly<Partial<Record<string,ClubDoor>>>;
export function atClubDoor(door:ClubDoor|undefined,person:{x:number;z:number;carId?:string|null;aircraftId?:string|null}|null|undefined):boolean;
