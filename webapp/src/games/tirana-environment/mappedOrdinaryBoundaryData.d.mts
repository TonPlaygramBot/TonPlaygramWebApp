import type {WallRow} from './mappedPerimeterWallData.mjs';
export type OrdinaryFenceStyle = 'metal-rail'|'wire-mesh'|'wood-rail';
export type OrdinaryBoundaryRow = WallRow | readonly [
  number,number,number,number,number,number,number,number,OrdinaryFenceStyle,boolean
];
export const ORDINARY_BOUNDARY_PANELS: readonly OrdinaryBoundaryRow[];
export const ORDINARY_BOUNDARY_SOURCE: Readonly<{
  sha256:string; bbox:readonly number[]; license:string; acquiredAt:string; attribution:string;
  sourceWays:Readonly<Record<'wall'|'fence',number>>;
  eligibleWays:Readonly<Record<'wall'|'fence',number>>;
  eligibleRows:number;
  streamCells:number; renderedLength:number; testedRaceRoutes:number;
  renderCompatible:Readonly<Record<'wall'|'fence',Readonly<{ways:number;panels:number;metres:number}>>>;
}>;
