import {BLENDER} from './blenderData.mjs';
import {RURAL_HOUSE_IDS} from './ruralData.mjs';
import {REVIEWED_BUILDING_HEIGHTS} from '../tirana-city-source/reviewedBuildingHeights.mjs';
export const CAMPUS_IDS=new Set(['174188540','174188545','344111050','344111059','344111131','467502142','467502143','467502157','467502158','467502169','467502170','467502179','467502180','548017163','548017164','548017165','548017460','548717179','548718011','1217286572','1217286573']);
export function housingProfile(b){
 const id=String(b.id);
 if(CAMPUS_IDS.has(id)){
  const modern=id==='1217286572'||id==='1217286573',colourful=id==='548017164';
  const colour=id==='174188545'?0xf0efea:modern?0xe3e2da:colourful?0x74797c:0xbfc2b9;
  return {kind:'campus',modern,colourful,colour,bay:modern?'campus-modern-bay':'campus-bay',
   spacing:modern?3.25:3.45,windowHeight:modern?1.9:1.65};
 }
 if((['house','detached','semidetached_house','terrace','villa'].includes(b.tags?.building)||(RURAL_HOUSE_IDS.has(String(b.id))&&b.tags?.building==='residential'&&b.h<=12))&&!b.tags?.construction){const modern=b.roofShape==='flat';return{kind:'house',modern,colourful:false,colour:modern?0xd6d3c8:0xd0bfa4,bay:RURAL_HOUSE_IDS.has(String(b.id))?'villa-bay':modern?'modern-house-bay':'house-bay',spacing:modern?3.6:3.5,windowHeight:modern?1.55:1.7};}
 return null;
}

// One layout for the existing Blender house kit and its district shell.
// No change to source heights, roof profiles, entrances or gameplay.
export function houseGrid(b,profile){
 const t=b.tags;
 if(profile?.kind!=='house'||profile.bay==='villa-bay'||!t||!b.neighbourhood||
    b.special||b.part||b.sourceBuildingId||b.minHeight||b.holes?.length||
    t['building:material']||t['building:colour']||t.historic||t.military||t.amenity||
    t.shop||t.tourism||t.construction||t['building:levels']==='0')return null;
 const levels=Math.max(1,Math.round(b.levels||b.h/3.2)),floor=b.h/levels;
 if(!(floor>=2&&floor<=6)||levels>24)return null;
 let front=-1,longest=4;
 for(let i=0;i<b.p.length;i++){
  const a=b.p[i],c=b.p[(i+1)%b.p.length];
  const length=Math.hypot(c[0]-a[0],c[1]-a[1]);
  if(length>longest){front=i;longest=length;}
 }
 // Fit the complete frame and sill, including short recorded storeys.
 // The lintel must stay within the ground storey as well.
 const scaleY=Math.min(1,floor/3.2);
 return {levels,floor,front,scaleY,centre:profile.windowHeight*scaleY,
  glassHeight:(profile.modern?2.10:1.55)*scaleY,
  glassWidth:profile.modern?2.4:1.4,halfFrame:profile.modern?1.285:1.15,
  spacing:profile.spacing,doorScale:Math.min(1,(floor-.10)/2.555)};
}

export function houseFace(grid,length,front){
 const columns=Math.min(24,Math.floor(length/grid.spacing));
 if(!columns)return null;
 const pitch=length/columns;
 // Odd runs give the middle bay to the door. On even runs the door
 // is between two windows, so clear the 1.80 m canopy on both sides.
 const entry=front&&columns%2 ? (columns-1)/2 : -1;
 const scaleX=front&&entry===-1?Math.min(1,(pitch/2-.97)/grid.halfFrame):1;
 const w=Math.round(255*grid.glassWidth*scaleX/pitch);
 const h=Math.round(255*grid.glassHeight/grid.floor);
 return {columns,entry,scaleX,first:grid.centre,spacing:grid.floor,max:grid.levels,size:w*256+h};
}

// The old Blender run includes houses outside the retained map. Only promote
// a cap when its eaves still match the active footprint and source height.
// Positions in the kit were rounded to 0.1 mm, so allow 1 mm for the join.
export function mappedHouseRoof(b){
 const anchor=BLENDER.roofs[b.id],t=b.tags;
 if(!anchor||!b.neighbourhood||b.part||b.special||b.minHeight||b.holes?.length||
    b.roofShape||t?.['roof:shape']||t?.['roof:material']||
    t?.historic||t?.amenity||housingProfile(b)?.kind!=='house')return null;
 const mesh=BLENDER.models['roof-'+b.id];
 if(!mesh||b.p.length<3||b.p.length>mesh.p.length/3)return null;
 // Reviewed storeys end at the eaves. Validate the Blender kit against
 // the original wall before lifting the whole pitch onto the new one.
 const review=b.visualHeightSource&&REVIEWED_BUILDING_HEIGHTS[b.id];
 const eaves=review&&review.previous===b.originalHeight&&review.levels===b.visualLevels&&
   b.h===review.levels*32/10 ? review.previous : b.h;
 if(anchor.height<=eaves)return null;
 const {p}=mesh;
 let matched=0;
 for(let i=0;i<p.length;i+=3){
  if(p[i+1]<eaves-.001)return null;
  if(p[i+1]>eaves+.001)continue;
  const x=p[i]+anchor.x,z=p[i+2]+anchor.z;
  const corner=b.p.findIndex(a=>Math.abs(a[0]-x)<.001&&Math.abs(a[1]-z)<.001);
  if(corner<0)return null;
  matched|=1<<corner;
 }
 if(matched!==(1<<b.p.length)-1)return null;
 if(eaves===b.h)return {anchor,mesh};
 const lift=b.h-eaves;
 return {anchor:{...anchor,height:anchor.height+lift},mesh:{...mesh,p:p.map((v,i)=>i%3===1?v+lift:v)}};
}
