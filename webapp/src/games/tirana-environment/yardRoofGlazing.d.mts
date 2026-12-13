type Fitting={
  solar:boolean;w:number;h:number;side:number;origin:number[];across:number[];up:number[];normal:number[]
};
export function roofFitting(eaves:number[][],peaks:number[][],seed:number,occupied:number):Fitting|undefined;
export function appendGlazing(fit:Fitting,x0:number,z0:number,points:number[],colors:number[],uv:number[]):void;
