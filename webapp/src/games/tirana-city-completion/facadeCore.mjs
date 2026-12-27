import {mappedStoreys} from '../tirana-neighbourhood/mappedStoreys.mjs';
import {plainCivilianWall} from '../tirana-neighbourhood/plainCivilianWall.mjs';
import {coveredTo,firstExposedRow} from '../tirana-neighbourhood/partyWalls.mjs';
import {upperWindowCentres} from '../tirana-city-source/centralStoreys.mjs';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {regionalWindowBayDimensions,regionalWindowHeight,windowBayDimensions,windowGlassWidth} from '../tirana-neighbourhood/wallWindows.mjs';
import {mappedApartmentWindowRows} from '../tirana-neighbourhood/mappedApartmentWindowRows.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {allowsFacadeAirConditioner} from '../tirana-city-source/shopfrontClimate.mjs';
import {anchors,eastOwnsWall} from '../tirana-tabakeve/eastAnchors.mjs';
import {fitEntrance} from './mappedEntrance.mjs';
import {ENTRANCE_POINTS} from './entrancePoints.mjs';
import {hash} from './placementCore.mjs';
export function mappedEntrance(b,edges){
 return fitEntrance(b,edges,ENTRANCE_POINTS[b.id]);
}

const LOW_HOMES=new Set(['house','detached','semidetached_house','villa','terrace']);
function lowHomeGroundBays(b){
 const tags=b.tags||{},roof=Number(b.roofHeight)||0;
 const wallHeight=b.h-roof;
 return !b.special&&!b.part&&!b.name&&!tags.amenity&&!tags.historic&&!tags.military&&!tags.shop&&
   LOW_HOMES.has(tags.building)&&(b.minHeight||0)<.2&&wallHeight>=2.8&&b.h<=5.7;
}

const bespokeFronts=new Set(anchors.map(([id])=>String(id)));

// These generic outlines have an explicit floor count, but their use is
// unknown. Fit only their existing upper panes. Apartments, houses, civic
// sites, shop owners and custom elevations retain their own layout.
export function mappedFacadeStoreys(b){
 const t=b.tags;
 if(!b.neighbourhood||b.eastern||t?.building!=='yes'||!t['building:levels']||
    t['building:min_level']||t['roof:height']||t['roof:levels']||b.roofHeight||b.holes?.length||
    (t['roof:shape']&&t['roof:shape']!=='flat')||bespokeFronts.has(String(b.id))||
    (b.roofShape&&b.roofShape!=='flat')||b.reviewedWall!=null||b.reviewedElevation!=null||
    b.originalHeight!=null||b.visualLevels!=null||!plainCivilianWall(b))return null;
 const rows=mappedStoreys(b);
 return rows&&rows.length>=2&&rows.length<=80&&b.h/rows.length>=2.25&&b.h/rows.length<=5.5?rows:null;
}

/** Match the streamed shell's window rhythm; never add floors or replace a
 * photo-specific landmark. Bay detail is architectural interpretation. */
export function facadeModules(b,{allowEstimatedHeight=false,overlapsShop,partyWalls,publicShell=false,onWall}={}){
 if(!b.p?.length||!Number.isFinite(b.h)||b.h<3||b.heightSource==='unknown'&&!b.levels&&!allowEstimatedHeight||b.tags?.building==='construction'||b.tags?.construction)return [];
 const modules=[],seed=hash(b.id),residential=['apartments','residential'].includes(b.tags?.building);
 const style=cityFacadeCharacter(b);
 const edges=facadeEdges(b.p);if(!edges.length)return [];
 const front=edges.reduce((a,b)=>a.length>b.length?a:b);
 const entrance=mappedEntrance(b,edges);
 const lowHome=lowHomeGroundBays(b);
 const apartmentRows=mappedApartmentWindowRows(b);
 // Only enrich the already mapped residential grid. A generic building tag
 // or a private-house kit is not enough evidence of an apartment facade.
 const flats=residential&&apartmentRows&&style&&!b.part&&!b.name&&!b.sourceBuildingId&&
  !b.tags.shop&&!b.tags.tourism&&!b.tags.office&&!b.tags.craft;
 const storeys=apartmentRows||publicShell?null:mappedFacadeStoreys(b);
 const aligned=apartmentRows||storeys;
 const datum=aligned?buildingGround(b):0;
 const rows=apartmentRows?apartmentRows.filter(row=>row.ornament):storeys?.slice(1)??[];
 if(!aligned) for(const y of upperWindowCentres(b,Math.max((b.minHeight||0)+1.7,4.7),b.h-1,3.2))rows.push({y,height:1.51});
 for(const [i,e] of edges.entries()){
  // A confirmed shared wall also hides the fallback kit on buildings with
  // no mapped window grid. Keep the original front and any surveyed door.
  const other=partyWalls?.get(e.a);
  const covered=other?coveredTo(other,aligned?datum:buildingGround(b)):-Infinity;
  if(covered>=b.h-.02)continue;
  const dedicated=eastOwnsWall(b,e);
  // Keep the exact source face and its clearance while we still know the
  // column. A mapped entrance at a split vertex has no single receiving plane.
  const useWall=onWall&&!dedicated&&!publicShell;
  const bottom=Math.max(covered,b.minHeight||0);
  const top=b.h-(b.roofHeight||0);
  const fallback=(aligned?regionalWindowBayDimensions:windowBayDimensions)(e.length,style);
  const narrow=apartmentRows&&!fallback.columns&&e.length>=2.6;
  const columns=narrow?1:fallback.columns;
  const glassWidth=narrow?windowGlassWidth(e.length,Math.min(1.08,style?.maxGlass??1.08)):fallback.glassWidth;
  if(!columns)continue;
  // Native baked glazing spans 1.34 x 1.51 m. At an aligned bay its glass
  // faces sit in front of the merged fallback plane (+.055m), not on it.
  const scaleX=aligned?glassWidth/1.34:style?Math.max(.8,Math.min(1.23,glassWidth/1.45)):1;
  const offset=aligned ? .065 : 0;
  // The shell and merged glass omit covered apartment rows too. Keep the
  // original floor index so exposed panes retain their lighting and trim.
  const first=firstExposedRow(rows,covered);
  for(let floor=first;floor<rows.length;floor++)for(let j=0;j<columns;j++){
   const row=rows[floor];
   const u=(j+.5)*e.length/columns,x=e.a[0]+e.ux*u+e.nx*offset,z=e.a[1]+e.uz*u+e.nz*offset;
   if(overlapsShop?.upper?.(b.id,x,z,e.nx,e.nz,1.80*scaleX))continue;
   const y=datum+row.y;
   const base={x,z,y,yaw:Math.atan2(e.nx,e.nz),buildingId:b.id};
   const balcony=residential&&e.length>11&&j%3===1&&(seed+i)%3!==0;
   const window={...base,model:'window_bay',scaleX,scaleY:aligned?regionalWindowHeight(row.height,style)/1.51:1};
   if(flats&&!dedicated){
    // Preserve the source row number, including the unadorned retail tier.
    const ground=!apartmentRows[0].ornament;
    window.flat={style:style.id,column:j,row:floor+Number(ground),ground,sill:!balcony};
   }else if(storeys&&style&&!dedicated){
    // This kit covers an existing coded upper window. Retain its original
    // row across a party wall, without assigning an apartment or fittings.
    window.glazing={style:style.id,column:j,row:floor+1};
   }
   modules.push(window);
   if(useWall)onWall(window,offset,Math.min(u,e.length-u),row.y-bottom,top-row.y);
   if(dedicated)continue;
   if(balcony){
    const slab={...base,model:'balcony_bay'};
    modules.push(slab);
    if(useWall)onWall(slab,offset,Math.min(u,e.length-u),row.y-bottom,top-row.y);
   }
   else if(residential&&(j+floor+seed)%5===0&&allowsFacadeAirConditioner(b,row.y-.61)){
    // The Blender casing is .8 m wide, with its bracket .015 m in front
    // of the pivot. Mount it on the wall, independently of the glass offset.
    // Allow 6 cm past the scaled window stone and 4 cm to the bay boundary.
    const side=Math.max(1.22,.88*scaleX+.46);
    if(side+.44>e.length/(2*columns))continue;
    const back=offset+.015;
    const cx=x+e.ux*side-e.nx*back,cz=z+e.uz*side-e.nz*back;
    if(overlapsShop?.upper?.(b.id,cx,cz,e.nx,e.nz,.8))continue;
    const unit={...base,x:cx,z:cz,y:y-.25,model:'air_conditioner'};
    modules.push(unit);
    if(useWall)onWall(unit,offset-back,Math.min(u+side,e.length-u-side),row.y-.25-bottom,top-row.y+.25);
   }
  }
  // The existing ground-height shells previously had no window tier at all.
  // Fit the existing modeled window module inside a single visible storey.
  // On the entrance wall keep the doorway and window surrounds disjoint.
  if(lowHome&&e.length>=3.8&&1.53-1.51/2>covered+.02){
    const slots=Math.min(5,Math.max(1,Math.floor(e.length/3.1)));
    const bay=e.length/slots,scaleX=Math.min(1,bay/3.1);
    for(let slot=0;slot<slots;slot++){
      const d=(slot+.5)*bay;
      if(overlapsShop?.(b.id,e.a[0]+e.ux*d,e.a[1]+e.uz*d,e.nx,e.nz,1.76*scaleX))continue;
      if(e===front&&e.length>5&&Math.abs(d-e.length/2)<1.375+.88*scaleX+.18)continue;
      const homeWindow={x:e.a[0]+e.ux*d+e.nx*.03,z:e.a[1]+e.uz*d+e.nz*.03,y:1.53,
        yaw:Math.atan2(e.nx,e.nz),buildingId:b.id,model:'window_bay',scaleX};
      modules.push(homeWindow);
      if(useWall)onWall(homeWindow,.03,Math.min(d,e.length-d),1.53-bottom,top-1.53);
    }
  }
  // The generic longest-edge door falls in the Vjosa restaurant frontage.
  // Its threshold, glass doors and signage are owned by TabakeveQuarterLayer.
  const vjosa=String(b.id)==='651919189'&&Math.hypot(e.x-937.11,e.z-215.525)<.001;
  if(!entrance&&!vjosa&&covered<0&&(b.minHeight||0)<.2&&e===front&&e.length>5&&
     !overlapsShop?.(b.id,e.x,e.z,e.nx,e.nz,2.75)){
   const door={x:e.a[0]+e.ux*e.length/2,z:e.a[1]+e.uz*e.length/2,y:datum+1.25,yaw:Math.atan2(e.nx,e.nz),buildingId:b.id,model:'entrance_bay'};
   modules.push(door);
   if(useWall)onWall(door,0,e.length/2,1.25-bottom,top-1.25);
  }
 }
 // Only one ground-level doorway. If a storefront owns this position,
 // leave it to the storefront instead of moving it back to another wall.
 if(entrance&&!overlapsShop?.(b.id,entrance.x,entrance.z,Math.sin(entrance.yaw),Math.cos(entrance.yaw),2.75*entrance.scaleX))
  modules.push({...entrance,y:buildingGround(b)+1.25,buildingId:b.id,model:'entrance_bay'});
 return modules;
}
