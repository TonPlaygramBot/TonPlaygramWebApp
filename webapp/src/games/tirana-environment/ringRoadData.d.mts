/** OSM way(s) and start/end in local metres. A second way marks an inferred median. */
export type Divider = [number,number,number,number,number,number];
export type DirectionBoard = [string,number,number,number,'through'|'exit'|'link',string[],string,number];
export const DIVIDERS: Divider[];
export const DIRECTIONS: DirectionBoard[];
