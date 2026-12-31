export const GRASS_CONTACTS:4;
export const GRASS_STRIDE:number;
export const GRASS_TRACK_HALF_WIDTH:number;
export const GRASS_RECOVERY:number;
export type GrassContact={x:number;z:number;y:number;dx:number;dz:number;at:number;lastSupport:number;weight:number};
export type GrassFeet={x:number;z:number;heading?:number};
export class GrassFootprints {
  readonly contacts:GrassContact[];
  reset():void;
  update(seconds:number,feet:GrassFeet|undefined,y:number):GrassContact[];
}
