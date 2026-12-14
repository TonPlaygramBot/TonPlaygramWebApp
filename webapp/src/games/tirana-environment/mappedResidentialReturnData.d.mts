import type {OrdinaryBoundaryRow,ORDINARY_BOUNDARY_SOURCE} from './mappedOrdinaryBoundaryData.mjs';
export const RESIDENTIAL_RETURN_PANELS: readonly OrdinaryBoundaryRow[];
export const RESIDENTIAL_RETURN_SOURCE: typeof ORDINARY_BOUNDARY_SOURCE & Readonly<{
  additionalWays:number;
  estimatedPickets:Readonly<{ways:readonly number[];panels:number}>;
}>;
