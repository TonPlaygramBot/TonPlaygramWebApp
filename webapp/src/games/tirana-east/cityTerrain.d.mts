export const CITY_GRID:Readonly<{x:number;z:number;nx:number;nz:number;step:number}>;
export function cityHeightField():Float32Array;
export function cityAltitude(x:number,z:number):number;
export function streetGrade(x:number,z:number,dx:number,dz:number):number;
export function gradeAcceleration(x:number,z:number,dx:number,dz:number,speed:number):number;
