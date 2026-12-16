import {coveredTo} from '../tirana-neighbourhood/partyWalls.mjs';
import {upperWindowCentres} from '../tirana-city-source/centralStoreys.mjs';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {regionalWindowBayDimensions,regionalWindowHeight,windowBayDimensions,windowGlassWidth} from '../tirana-neighbourhood/wallWindows.mjs';
import {mappedApartmentWindowRows} from '../tirana-neighbourhood/mappedApartmentWindowRows.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {allowsFacadeAirConditioner} from '../tirana-city-source/shopfrontClimate.mjs';
import {eastOwnsWall} from '../tirana-tabakeve/eastAnchors.mjs';
import {hash} from './placementCore.mjs';
const LOW_HOMES=new Set(['house','detached','semidetached_house','villa','terrace']);
function lowHomeGroundBays(b){
 const tags=b.tags||{},roof=Number(b.roofHeight)||0;
 const wallHeight=b.h-roof;
 return !b.special&&!b.part&&!b.name&&!tags.amenity&&!tags.historic&&!tags.military&&!tags.shop&&
   LOW_HOMES.has(tags.building)&&(b.minHeight||0)<.2&&wallHeight>=2.8&&b.h<=5.7;
}

/** Match the streamed shell's window rhythm; never add floors or replace a
 * photo-specific landmark. Bay detail is architectural interpretation. */
export function facadeModules(b,{allowEstimatedHeight=false,overlapsShop,partyWalls}={}){
 if(!b.p?.length||!Number.isFinite(b.h)||b.h<3||b.heightSource==='unknown'&&!b.levels&&!allowEstimatedHeight||b.tags?.building==='construction'||b.tags?.construction)return [];
 const modules=[],seed=hash(b.id),residential=['apartments','residential'].includes(b.tags?.building);
 const style=cityFacadeCharacter(b);
 const edges=facadeEdges(b.p);if(!edges.length)return [];
 const front=edges.reduce((a,b)=>a.length>b.length?a:b);
 const lowHome=lowHomeGroundBays(b);
 const apartmentRows=mappedApartmentWindowRows(b);
 // Only enrich the already mapped residential grid. A generic building tag
 // or a private-house kit is not enough evidence of an apartment facade.
 const flats=residential&&apartmentRows&&style&&!b.part&&!b.name&&!b.sourceBuildingId&&
  !b.tags.shop&&!b.tags.tourism&&!b.tags.office&&!b.tags.craft;
 const datum=apartmentRows?buildingGround(b):0;
 const rows=apartmentRows?apartmentRows.filter(row=>row.ornament):[];
 if(!apartmentRows) for(const y of upperWindowCentres(b,Math.max((b.minHeight||0)+1.7,4.7),b.h-1,3.2))rows.push({y,height:1.51});
 for(const [i,e] of edges.entries()){
  // Reserve just the photographed face. The return and rear walls
  // keep their existing mounted frames, blinds and balconies.
  const face=b.reviewedElevation;
  if(face!=null){
   const start=b.p.indexOf(e.a);
   if(Array.isArray(face)?face.includes(start):face===start)continue;
  }
  const other=partyWalls?.get(e.a);
  const cover=other?coveredTo(other,buildingGround(b)):-Infinity;
  if(cover>=b.h-.02)continue;
  const dedicated=eastOwnsWall(b,e);
  const fallback=(apartmentRows?regionalWindowBayDimensions:windowBayDimensions)(e.length,style);
  const narrow=apartmentRows&&!fallback.columns&&e.length>=2.6;
  const columns=narrow?1:fallback.columns;
  const glassWidth=narrow?windowGlassWidth(e.length,Math.min(1.08,style?.maxGlass??1.08)):fallback.glassWidth;
  if(!columns)continue;
  // Native baked glazing spans 1.34 x 1.51 m. At an aligned bay its glass
  // faces sit in front of the merged fallback plane (+.055m), not on it.
  const scaleX=apartmentRows?glassWidth/1.34:style?Math.max(.8,Math.min(1.23,glassWidth/1.45)):1;
  const offset=apartmentRows ? .065 : 0;
  for(const [floor,row] of rows.entries())for(let j=0;j<columns;j++){
   // Keep the original floor number above a shorter neighbouring roof.
   if(row.y-row.height/2<=cover+.02)continue;
   const u=(j+.5)*e.length/columns,x=e.a[0]+e.ux*u+e.nx*offset,z=e.a[1]+e.uz*u+e.nz*offset;
   if(overlapsShop?.upper?.(b.id,x,z,e.nx,e.nz,1.80*scaleX))continue;
   const y=datum+row.y;
   const base={x,z,y,yaw:Math.atan2(e.nx,e.nz),buildingId:b.id};
   const balcony=residential&&row.y-1.45>cover+.02&&e.length>11&&j%3===1&&(seed+i)%3!==0;
   const window={...base,model:'window_bay',scaleX,scaleY:apartmentRows?regionalWindowHeight(row.height,style)/1.51:1};
   if(flats&&!dedicated){
    // Preserve the source row number, including the unadorned retail tier.
    const ground=!apartmentRows[0].ornament;
    window.flat={style:style.id,column:j,row:floor+Number(ground),ground,sill:!balcony};
   }
   modules.push(window);
   if(dedicated)continue;
   if(balcony)modules.push({...base,model:'balcony_bay'});
   else if(residential&&(j+floor+seed)%5===0&&allowsFacadeAirConditioner(b,row.y-.60))modules.push({...base,x:x+e.ux*1.22,z:z+e.uz*1.22,y:y-.25,model:'air_conditioner'});
  }
  // The existing ground-height shells previously had no window tier at all.
  // Fit the existing modeled window module inside a single visible storey.
  // On the entrance wall keep the doorway and window surrounds disjoint.
  if(cover>0)continue;
  if(lowHome&&e.length>=3.8){
    const slots=Math.min(5,Math.max(1,Math.floor(e.length/3.1)));
    const bay=e.length/slots,scaleX=Math.min(1,bay/3.1);
    for(let slot=0;slot<slots;slot++){
      const d=(slot+.5)*bay;
      if(overlapsShop?.(b.id,e.a[0]+e.ux*d,e.a[1]+e.uz*d,e.nx,e.nz,1.76*scaleX))continue;
      if(e===front&&e.length>5&&Math.abs(d-e.length/2)<1.375+.88*scaleX+.18)continue;
      modules.push({x:e.a[0]+e.ux*d+e.nx*.03,z:e.a[1]+e.uz*d+e.nz*.03,y:1.53,
        yaw:Math.atan2(e.nx,e.nz),buildingId:b.id,model:'window_bay',scaleX});
    }
  }
  // The generic longest-edge door falls in the Vjosa restaurant frontage.
  // Its threshold, glass doors and signage are owned by TabakeveQuarterLayer.
  const vjosa=String(b.id)==='651919189'&&Math.hypot(e.x-937.11,e.z-215.525)<.001;
  if(!vjosa&&(b.minHeight||0)<.2&&e===front&&e.length>5&&
     !overlapsShop?.(b.id,e.x,e.z,e.nx,e.nz,2.75))modules.push({x:e.a[0]+e.ux*e.length/2,z:e.a[1]+e.uz*e.length/2,y:datum+1.25,yaw:Math.atan2(e.nx,e.nz),buildingId:b.id,model:'entrance_bay'});
 }
 return modules;
}
