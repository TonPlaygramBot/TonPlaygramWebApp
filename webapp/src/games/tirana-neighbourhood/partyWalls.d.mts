type WallOwner={p:number[][];h:number};
export type PartyWalls=WeakMap<number[],WallOwner>;
export type AdjacentWalls=Pick<PartyWalls,'get'>;
export function indexPartyWalls(buildings:readonly WallOwner[]):PartyWalls;
export function coveredTo(other:WallOwner|undefined,base:number):number;
export function firstExposedRow(rows:readonly {y:number;height:number}[],covered:number):number;
