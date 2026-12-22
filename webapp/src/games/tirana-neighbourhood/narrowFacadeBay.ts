// The mapped wall shader already draws narrow approximate panes on ordinary
// residential shells. Give those panes the same close geometry as the wide
// bays, and admit one facade bay on otherwise blank low-rise generic shells.
// This is original decorative artwork, never an inventory of real windows.
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import {housingProfile} from '../tirana-east/housingCore.mjs';
import {plainCivilianWall} from './plainCivilianWall.mjs';
import {mappedApartmentWindowRows} from './mappedApartmentWindowRows.mjs';
import {regionalWindowBayDimensions,wallWindowProjection,windowBayDimensions,windowGlassWidth} from './wallWindows.mjs';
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
export function narrowFacadeBay(b:any,rows:readonly Row[],length:number,character:Character,forceBare=false) {
 if(length<2.6||regionalWindowBayDimensions(length,character).columns||windowBayDimensions(length,character).columns||!rows.length||
   !eligible(b)||!wallWindowProjection(b,rows,length,character,true,true,forceBare))return null;
 return {columns:1,glassWidth:windowGlassWidth(length,Math.min(1.08,character?.maxGlass??1.08))};
}
