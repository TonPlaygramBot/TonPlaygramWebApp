/** Metres in the shared city frame, blade rotations in radians. A single
 * street uses an empty second name, yawA along its road and yawB = 0. */
export type JunctionNameRow=readonly [id:string,x:number,z:number,first:string,second:string,yawA:number,yawB:number];
export const JUNCTION_NAMES:readonly JunctionNameRow[];
