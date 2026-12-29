import type {Road} from './roadSurfaceCore.mjs';

export type RaceCoverage = (x:number,z:number)=>boolean;

// A closed circuit supplies its own asphalt at 11.5 cm. Only recess the
// mapped road and supporting slab when the race follows the full span.
// A crossing at a single point must not lower a neighbouring bridge.
export function underRaceRibbon(road:Road, covers?:RaceCoverage){
  if(!covers || !road.bridge || road.walk || road.tunnel)return false;
  const {a,b}=road;
  return covers(a[0],a[1]) && covers(b[0],b[1])
    && covers((a[0]+b[0])*.5,(a[1]+b[1])*.5);
}
