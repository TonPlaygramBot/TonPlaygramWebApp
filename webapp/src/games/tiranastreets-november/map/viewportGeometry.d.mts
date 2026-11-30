type CameraRect={x:number;z:number;w:number;h:number};
type WindowCells=[number,number,number,number];
type FeatureBounds={minX:number;minZ:number;maxX:number;maxZ:number};
export function mapCellWindow(rect:CameraRect):WindowCells;
export function featureBounds(points:Iterable<readonly number[]>):FeatureBounds|null;
export function createMapGeometryIndex<T>(items:ReadonlyArray<T>,boundsFor:(item:T)=>FeatureBounds|null):(window:WindowCells)=>T[];
