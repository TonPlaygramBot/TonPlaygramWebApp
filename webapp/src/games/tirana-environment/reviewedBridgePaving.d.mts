import type {Road,Polygon} from './roadSurfaceCore.mjs';
export function reviewedBridgePavingFor(roads:readonly Road[],enabled?:boolean):
  (road:Road)=>Polygon|undefined;
