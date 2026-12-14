export {reviewedSurface} from '../tirana-environment/reviewedSurface.mjs';
export function corridorMaterialId(name:unknown):number;
export function corridorRoadMaterialId(road:{name?:string;walk?:boolean;bridge?:boolean;a?:number[];b?:number[];tags?:Record<string,unknown>}|null|undefined,sidewalk?:boolean):number;
export const BLLOKU_SURFACE_BOUNDS:readonly number[];
import type {Road} from '../tirana-environment/roadSurfaceCore.mjs';
export const STREET_FINISH:Readonly<{concrete:19;compacted:20;paving:21;steps:22;residential:23;driveway:24;parking:25}>;
export function streetSurfaceStyle(road:Road,sidewalk?:boolean):number;
export function streetProjection(road:Road,style:number):{x:number;z:number;bias:number}|undefined;
