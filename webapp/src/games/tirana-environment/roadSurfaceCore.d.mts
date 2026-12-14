export type Road = {a:number[];b:number[];w:number;walk?:boolean;bridge?:boolean;tunnel?:boolean;[key:string]:any};
export type Polygon = number[][][];
type BendCaps = WeakMap<Road, [number,number]>;
export function roadBendCaps(roads:Road[]):BendCaps;
export function roadRing(road:Road,width?:number,extension?:number,caps?:BendCaps):number[][]|null;
export function roadSurfaceIndex(roads:Road[],size?:number,options?:{groundOnly?:boolean;includePaving?:boolean}):(polygon:Polygon)=>Polygon[];
export function bounds(ring:number[][]):number[];
export function splitRoadCells(roads:Road[],size?:number,caps?:BendCaps):Map<string,{key:string;x:number;z:number;roads:Road[];bounds:number[]}>;

export function clipRingToBounds(ring:number[][],box:number[]):number[][];

export function generatedPavingRing(road:Road,caps?:BendCaps):number[][]|null;
export function isConvex(ring:number[][]):boolean;
export function signedArea(ring:number[][]):number;
export function subtractConvex(subject:number[][],mask:number[][]):number[][][];
