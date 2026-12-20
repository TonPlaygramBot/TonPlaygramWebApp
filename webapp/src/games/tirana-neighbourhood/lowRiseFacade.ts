// Single-storey visual treatment. Keep the original floor, projected openings,
// OSM outline and glass size, even on shells with only an estimated height.
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import {facadeFinish} from './upperFacade';
import {plainCivilianWall} from './plainCivilianWall.mjs';
export {plainCivilianWall};

export type Building = {
  id: string | number; p:number[][]; h:number; minHeight?:number; name?:string;
  special?:string; part?:boolean; sourceBuildingId?:string; tags?:Record<string,string>;
};

// Bit 8 is spare in the packed 9-bit finish. The lower byte is the ordinary
// pane code base, shared with the detailed glass pass. No new vertex buffers.
export const LOW_WALL = 256;
export function lowRiseFinish(b:Building, rows:readonly {y:number;height:number}[]) {
  if (!(b.h>=2.9 && b.h<=4.45) || Number(b.tags?.['building:levels'])>1 ||
    rows.length!==1 || rows[0].y-rows[0].height/2<.53 ||
    b.h-rows[0].y-rows[0].height/2<.36 || !plainCivilianWall(b) || CIVIC_EXTERIORS.has(String(b.id))) return 0;
  // Reuse the existing low-rise pane proportions and blind palette on the
  // one existing tier. No residential use is assigned to generic outlines.
  return LOW_WALL + facadeFinish(b,{id:'city-low-rise'});
}
