import type {Road} from './roadSurfaceCore.mjs';
export function asphaltFinish(road:Road,style:number):number;
export function streetWearBands(road:Road,style:number):number;
export const ASPHALT_WEAR_GLSL:string;
export const ASPHALT_ROUGHNESS_GLSL:string;
export function warpAsphaltUV(fragment:string,chunks:{map_fragment:string;normal_fragment_maps:string;roughnessmap_fragment:string},metres:string,bands:string):string;
