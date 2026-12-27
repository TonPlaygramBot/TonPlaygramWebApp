export type Bay = {x:number; z:number; yaw:number; w:number; d:number};
export type Cut = [number,number,number,number] | null;
export function parkingRow(bays:readonly Bay[]):Bay[];
export function insetBay(bay:Bay, cut?:Cut):Bay|null;
