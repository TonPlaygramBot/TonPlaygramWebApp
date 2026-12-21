import type {Road} from './roadSurfaceCore.mjs';
export function reviewedBridgePavingFor(roads:readonly Road[],enabled?:boolean):
  (road:Road)=>Readonly<{width:number;ox:number;oz:number}>|undefined;
