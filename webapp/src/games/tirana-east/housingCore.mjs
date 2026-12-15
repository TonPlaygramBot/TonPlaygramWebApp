import {RURAL_HOUSE_IDS} from './ruralData.mjs';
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
