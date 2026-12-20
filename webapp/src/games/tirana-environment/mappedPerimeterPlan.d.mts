import type {WORLD} from '../tiranastreets/shared/world.mjs';
import type {WallPanel} from './perimeterWallCore.mjs';

type MapLayout=Pick<typeof WORLD,'roads'|'buildings'|'water'>;
type Mask=(x:number,z:number,pad:number)=>boolean;
export type HedgePanel=Omit<WallPanel,'style'> & {style:'hedge'};
export type PerimeterSolid={
  id:string;
  p:[number,number][];
  baseY:number;
  h:number;
  style:WallPanel['style'];
  surveyedHeight:boolean;
};
export function mappedPerimeterCells(world:MapLayout,excluded?:Mask):Map<string,WallPanel[]>;
export function mappedHedgeCells(world:MapLayout,excluded?:Mask):Map<string,HedgePanel[]>;
export function mappedPerimeterSolids(world:MapLayout):readonly PerimeterSolid[];
export type GateLeaf={key:string;x:number;z:number;yaw:number;height:number;id:number};
export function mappedGateLeaves(world:MapLayout,cells:Map<string,WallPanel[]>,excluded?:Mask):Map<string,GateLeaf[]>;
