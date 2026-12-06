export function streetOpticalView(
  player?: {weapon?:string;inventory?:Record<string,unknown>;carId?:string|null;aircraftId?:string|null;health?:number}|null,
  body?: {aim?:boolean;action?:unknown;wall?:number}|null,
  access?: {binoculars?:boolean;parachute?:{open?:boolean}}|null,
  inVehicle?:boolean
): Readonly<{mode:'none'|'iron'|'scope'|'binoculars';zoom:number;hideHeldProp:boolean}>;

export function streetOpticalBlend(dt:number,quick?:boolean):number;
