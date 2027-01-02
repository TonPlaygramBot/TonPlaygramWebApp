export type Road = {a:number[];b:number[];w:number;walk?:boolean;bridge?:boolean;tunnel?:boolean;[key:string]:any};
export type Polygon = number[][][];
export type BendCaps = WeakMap<Road, [number,number,number?]>;
export function roadBendSteps(roads:Road[],exclusions?:ReadonlySet<string>):Generator<undefined,BendCaps>;
export function roadBendCaps(roads:Road[],exclusions?:ReadonlySet<string>):BendCaps;
export function streamedRoadBends(roads:Road[]):Generator<undefined,BendCaps>;
export function staticRoadBends(roads:Road[]):BendCaps;
export function roadRing(road:Road,width?:number,extension?:number,caps?:BendCaps):number[][]|null;
export function roadSurfaceMasks(roads:Road[],size?:number,caps?:BendCaps):Record<'carriageway'|'plaza'|'grass',(polygon:Polygon)=>Polygon[]>;
export function roadSurfaceIndex(roads:Road[],size?:number,options?:{groundOnly?:boolean;includePaving?:boolean}):(polygon:Polygon)=>Polygon[];
export function bounds(ring:number[][]):number[];
export function splitRoadCells(roads:Road[],size?:number,caps?:BendCaps):Map<string,{key:string;x:number;z:number;roads:Road[];bounds:number[]}>;

export function clipRingToBounds(ring:number[][],box:number[]):number[][];

export function generatedPavingRing(road:Road,caps?:BendCaps):number[][]|null;
export function isConvex(ring:number[][]):boolean;
export function signedArea(ring:number[][]):number;
export function subtractConvex(subject:number[][],mask:number[][]):number[][][];
export function junctionCutSteps(roads:readonly Road[],bends:BendCaps,onPlane:(point:number[])=>boolean):Generator<undefined,Map<Road,Polygon>>;
export function cutJunctionStrip(batch:{positions:number[];styles:number[];indices:number[]},first:number,masks:Polygon,y:number,style:number,projection?:{x:number;z:number;bias:number}):void;
