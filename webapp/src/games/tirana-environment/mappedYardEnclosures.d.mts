import type {OrdinaryBoundaryRow} from './mappedOrdinaryBoundaryData.mjs';
export const YARD_ENCLOSURES: readonly OrdinaryBoundaryRow[];
export type YardHedgeRow = readonly [
  number,number,number,number,number,number,number,number,'hedge',boolean
];
export const YARD_HEDGES: readonly YardHedgeRow[];
export const YARD_OPENINGS: readonly (readonly [number,number,number,number,number,number])[];
