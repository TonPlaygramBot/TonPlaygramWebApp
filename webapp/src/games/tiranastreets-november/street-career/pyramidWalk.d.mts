import type {Point} from '../../tirana-landmarks/nativeLocations.mjs';
export const PYRAMID: Readonly<{id:'pyramid';way:string;yaw:number}>;
export const DECK: number;
export const STEPS: readonly {radius:number;y:number;cap?:boolean}[];
export function pyramidWalk(world:{landmarks:readonly (Point & {id:string})[]}):{
  solids:{id:string;p:number[][];baseY:number;minY:number;h:number;pyramidStep:boolean}[];
  floor(x:number,z:number):number;
  onFlight(x:number,z:number):boolean;
}|undefined;
