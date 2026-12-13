export type GuideLine=readonly [name:string,direction:-1|0|1,kind:'place'|'road'|'sight'];
export type GuideSignRow=readonly [id:string,x:number,z:number,yaw:number,first:GuideLine,second:GuideLine];
export const GUIDE_SIGNS:readonly GuideSignRow[];
