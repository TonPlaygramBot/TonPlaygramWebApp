import {RESIDENTIAL_YARD_ROWS} from '../tirana-environment/residentialYardData.mjs';
import {hash} from '../tirana-city-completion/placementCore.mjs';
import {ENTRANCE_POINTS} from '../tirana-city-completion/entrancePoints.mjs';
import {anchors} from '../tirana-tabakeve/eastAnchors.mjs';
// Single-storey treatment, retaining the original tier and source outline.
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

const yardOwners=new Set(RESIDENTIAL_YARD_ROWS.map(row=>row[7]));
const easternFronts=new Set(anchors.map(([id])=>String(id)));

export function unclaimedStreetLevel(b:Building){
  const t=b.tags;
  return !!t&&!t.brand&&!t.healthcare&&!t.government&&!t.entrance&&!yardOwners.has(hash(String(b.id)));
}

type LowHouse=Building & {
  neighbourhood?:boolean;eastern?:boolean;roofHeight?:number|null;roofShape?:string|null;
  reviewedWall?:number;reviewedElevation?:unknown;reviewedCentralRelation?:boolean;
  originalHeight?:number;visualLevels?:number;
};

/** The completion kit centres its doorway on the last longest outer wall.
 * On one-tier walls only, fit a pair either side of that same centreline.
 * Leave the fitted houses, surveyed entrances, yard screens and shops alone.
 * Callers already have the packed finish and the exposed rows of each wall. */
export function lowRiseFront(b:LowHouse,finish:number){
  if(!(finish&LOW_WALL)||!b.neighbourhood||b.eastern||b.h<3||b.roofHeight||
     b.reviewedWall!=null||b.reviewedElevation!=null||b.reviewedCentralRelation||
     b.originalHeight!=null||b.visualLevels!=null||b.tags?.['roof:height']||
     (b.roofShape&&b.roofShape!=='flat')||(b.tags?.['roof:shape']&&b.tags['roof:shape']!=='flat')||
     !unclaimedStreetLevel(b)||ENTRANCE_POINTS[String(b.id)]||easternFronts.has(String(b.id)))return;
  let start:number[]|undefined,length=5;
  for(let i=0;i<b.p.length;i++){
    const a=b.p[i],q=b.p[(i+1)%b.p.length],size=Math.hypot(q[0]-a[0],q[1]-a[1]);
    if(size>5&&size>=length){length=size;start=a;}
  }
  if(!start)return;
  // Reserve a full 2.8 m canopy, jamb clearance, a corner pier and drain.
  // If the wall is too short for two flanking lights, leave just the door.
  const columns=length<6.6?0:Math.max(2,Math.min(24,2*Math.floor(length/8)));
  if(!columns)return {start,columns,pitch:0,inset:0,glassWidth:0};
  // Move the outermost centres at most 70 cm toward the ends. The same
  // cropped horizontal interval projects onto the distant four-vertex wall.
  const pitch=Math.max(length/columns,Math.min(5.1,(length+1.4)/columns));
  const inset=(columns-length/pitch)/2;
  // Largest half-sill is .9 m per 1.4 m of glass in the regional kit.
  const glassWidth=Math.min(1.45,(pitch/2-1.60)/.65);
  return {start,columns,pitch,inset,glassWidth};
}
