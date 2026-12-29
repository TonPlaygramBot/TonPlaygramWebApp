// The mapped wall shader already draws narrow approximate panes on ordinary
// residential shells. Give those panes the same close geometry as the wide
// bays, and admit one facade bay on otherwise blank low-rise generic shells.
// This is original decorative artwork, never an inventory of real windows.
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import {housingProfile} from '../tirana-east/housingCore.mjs';
import {plainCivilianWall} from './plainCivilianWall.mjs';
import {mappedApartmentWindowRows} from './mappedApartmentWindowRows.mjs';
import {regionalWindowBayDimensions,regionalWindowHeight,wallWindowProjection,windowBayDimensions,windowGlassWidth} from './wallWindows.mjs';
type Row={y:number;height:number};
type Character=Parameters<typeof regionalWindowBayDimensions>[1];

function eligible(b:any) {
 return !!b.neighbourhood && plainCivilianWall(b) && !CIVIC_EXTERIORS.has(String(b.id)) &&
   b.reviewedWall==null && b.reviewedElevation==null && !b.reviewedCentralRelation &&
   !b.holes?.length && b.originalHeight==null && b.visualLevels==null &&
   !housingProfile(b) && !mappedApartmentWindowRows(b) && !b.roofHeight && !b.tags?.['roof:height'] &&
   (!b.roofShape||b.roofShape==='flat') && (!b.tags?.['roof:shape']||b.tags['roof:shape']==='flat');
}

// Return an existing edge index, or -1. A single approximate window on the
// longest suitable wall avoids inventing an entire plan on an ambiguous shed.
export function bareLowRiseEdge(b:any, rows:readonly Row[], character:Character) {
 if(rows.length!==1||b.h<2.9||b.h>4.45||rows[0].y-rows[0].height/2<.53||
   b.h-rows[0].y-rows[0].height/2<.36||!eligible(b)||b.tags.building!=='yes')return -1;
 let area=0,index=-1,longest=2.6;
 for(let i=0;i<b.p.length;i++){
  const a=b.p[i],c=b.p[(i+1)%b.p.length],length=Math.hypot(c[0]-a[0],c[1]-a[1]);
  area+=a[0]*c[1]-c[0]*a[1];
  // Only buildings without any original projected opening qualify.
  if(wallWindowProjection(b,rows,length,character,true,true))return -1;
  if(length>=longest){index=i;longest=length;}
 }
 return Math.abs(area)/2>=8?index:-1;
}

// Shares the exact projected window dimensions. No fitted glass is created
// where the window shader has no bay, except the guarded one-edge fallback.
export function narrowFacadeBay(b:any,rows:readonly Row[],length:number,character:Character,forceBare=false,careerDetail=false) {
 // A district pitch can admit one bay before the regional 4 m cap does.
 // Career uses the regional count for both the projected wall and the close
 // glass. In that gap only the projected narrow pane needs a matching mesh.
 if(length<2.6||!rows.length||regionalWindowBayDimensions(length,character).columns||
   (!careerDetail&&windowBayDimensions(length,character).columns)||
   !eligible(b)||!wallWindowProjection(b,rows,length,character,true,true,forceBare))return null;
 return {columns:1,glassWidth:windowGlassWidth(length,Math.min(1.08,character?.maxGlass??1.08))};
}

/** The existing ordinary upper glass is flat. Reuse the narrow-bay stone
 * sill design, without adding any new openings or changing a wall/collider.
 * Count every existing regional pane conservatively before allowing any
 * sills: large blocks retain the original appearance rather than partial
 * detailing or an unbounded mesh. */
export function ordinarySillEligible(b:any,rows:readonly Row[],lengths:readonly number[],character:Character) {
 if(!eligible(b)||rows.length<2||b.tags?.operator||b.tags?.official_name||b.tags?.emergency||
   b.tags?.police||b.tags?.security||b.tags?.access||b.special||!lengths.length||
   lengths.some(length=>!Number.isFinite(length)||length<=0))return false;
 // Only conventional rectangular walls in this first geometry pass. An
 // acute corner can make two outward sill lips meet despite per-edge spacing.
 if(b.p?.length!==4||lengths.length!==4)return false;
 for(let i=0;i<4;i++){
  const p=b.p[i],q=b.p[(i+1)%4],r=b.p[(i+2)%4];
  const dot=((q[0]-p[0])*(r[0]-q[0])+(q[1]-p[1])*(r[1]-q[1]))/(lengths[i]*lengths[(i+1)%4]);
  if(!Number.isFinite(dot)||Math.abs(dot)>.1)return false;
 }
 const panes=rows.length*lengths.reduce((count,length)=>count+regionalWindowBayDimensions(length,character).columns,0);
 return panes>0&&panes<=24;
}

/** Add a small external physical surround around the existing glass datum.
 * No new or recessed wall openings: only the glass appears back from the
 * stone rim. Keep the previously accepted sill as the base of the surround. */
export function ordinarySurroundPaneCount(b:any,rows:readonly Row[],lengths:readonly number[],character:Character) {
 if(!ordinarySillEligible(b,rows,lengths,character))return 0;
 const upper=rows.filter(row=>row.y-regionalWindowHeight(row.height,character)/2>2.2);
 // No lintel over the existing roof or an adjoining upper row.
 if(!upper.length||upper.some(row=>{
  const half=regionalWindowHeight(row.height,character)/2;
  return !Number.isFinite(half)||half<=0||row.y+half+.06>b.h-.12||
   rows.some(other=>other!==row&&other.y>row.y&&row.y+half+.06>other.y-regionalWindowHeight(other.height,character)/2-.08);
 }))return 0;
 const panes=upper.length*lengths.reduce((count,length)=>count+regionalWindowBayDimensions(length,character).columns,0);
 return panes>0&&panes<=16?panes:0;
}

// This visual pass reserves complete buildings in existing source order.
// Share the same object across a cell's incremental build slices; never
// partially dress a building or let quality toggles alter cached geometry.
export const ORDINARY_SURROUND_CELL_PANES=16;
export type OrdinarySurroundBudget={remaining:number};
export function reserveOrdinarySurround(budget:OrdinarySurroundBudget,panes:number){
 if(!Number.isInteger(budget.remaining)||budget.remaining<0||budget.remaining>ORDINARY_SURROUND_CELL_PANES||
   !Number.isInteger(panes)||panes<=0||panes>budget.remaining)return false;
 budget.remaining-=panes;
 return true;
}
