import type {State,NPC} from '../shared/engine.mjs';
import type {Point} from '../../tirana-landmarks/nativeLocations.mjs';
export const PYRAMID: Readonly<{id:'pyramid';way:string;yaw:number}>;
export const DECK: number;
export const STEPS: readonly {radius:number;y:number;cap?:boolean}[];
export function pyramidWalk(world:{landmarks:readonly (Point & {id:string})[]}):{
  x:number; z:number;
  solids:{id:string;p:number[][];baseY:number;minY:number;h:number;pyramidStep:boolean}[];
  floor(x:number,z:number):number;
  onFlight(x:number,z:number):boolean;
}|undefined;
export function pyramidVisitors(state:State,pyramid:ReturnType<typeof pyramidWalk>):void;
export function walkVisitor(n:NPC,dt:number,now:number,pyramid:ReturnType<typeof pyramidWalk>):boolean;
