import {regionalWindowBayDimensions} from './wallWindows.mjs';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';

// Kavajës and 21 Dhjetori. The exact archived footprint and use are checked
// by reviewedBuildingHeight before any of these visual parts can be drawn.
// See docs/tirana-reviewed-building-heights.md for photographic references.
export function kavajaFrontage(building, edge, rows) {
 const parts=[];
 if(building.reviewedWall==null||rows.length!==building.visualLevels)return parts;
 const start=building.p.indexOf(edge.a);
 const glass=0x4e6571, frame=0xeee5d8, metal=0x343337;
 const add=(u,y,z,w,h,d,color)=>parts.push({u,y,z,w,h,d,color});
 const length=edge.length;
 const band=(y,z,h,d,color)=>add(length/2,y,z,length-.06,h,d,color);
 const clinic=building.id==='400651071'&&(start===0||start===1);
 const bank=building.id==='1010185352'&&(start===1||start===2);
 const sport=building.id==='1196135047'&&(start===4||start===5);
 const ochre=building.id==='1196135182'&&start===2;
 if(clinic||bank||sport||ochre){
  // Match the window centres of the shared near and far building meshes.
  const {columns}=regionalWindowBayDimensions(length,cityFacadeCharacter(building));
  if(!columns)return parts;
  const pitch=length/columns;
  const balcony=(u,y,w,color)=>{
   const bottom=y-1.47;
   add(u,bottom,.41,w,.14,.87,frame);
   add(u,bottom+.54,.8,w,.98,.13,color);
   add(u,bottom+1.07,.81,w,.07,.15,metal);
   for(const sign of [-1,1])add(u+sign*(w-.1)*.5,bottom+.54,.39,.1,.98,.77,color);
  };
  const cooler=(u,y)=>{
   add(u,y,.28,.85,.52,.42,frame);
   for(let k=-1;k<=1;k++)add(u,y+k*.115,.5,.55,.045,.035,0x76777a);
  };
  band(building.h-.13,.12,.21,.31,frame);
  if(bank){
   // Two different street fronts share the pink corner. The upper fascia
   // stops above the existing storefront sign.
   const lemon=0xf4dc8e;
   const bay=pitch*.91;
   const u=(start===2?columns-1.5:1.5)*pitch;
   add(u,(building.h+3.4)/2,.07,bay,building.h-3.4,.09,lemon);
   band(3.39,.18,.25,.4,lemon);
   for(let i=1;i<rows.length;i++){
    const y=rows[i].y;
    if(i<rows.length-1)balcony(u,y,bay,lemon);
    if(i<3||i===rows.length-1){
     add(u,y+.52,.72,bay-.1,1.85,.06,glass);
     for(let j=-2;j<=2;j++)add(u+j*(bay-.15)/4,y+.52,.77,.06,1.85,.05,frame);
    }
   }
  }else if(clinic){
   const tint=0xa38d99;
   for(const row of rows.slice(1)){
    band(row.y-1.48,.06,.09,.18,tint);
    for(const col of [1,columns-2])balcony((col+.5)*pitch,row.y,pitch*.83,tint);
    cooler(pitch*2,row.y-.85);
   }
   add(length-.23,(building.h+3.3)/2,.18,.11,building.h-3.3,.11,metal);
  }else if(sport){
   for(const row of rows.slice(1))band(row.y-1.37,.08,.34,.2,0xe8b1c6);
   const u=start===5?length-pitch*.55:pitch*.55;
   for(const row of rows.slice(1))balcony(u,row.y,pitch*.85,0xe8b1c6);
   if(start===5){
    const y=rows[2].y;
    add(u,y+.88,.41,pitch*.85,.12,.84,0x21877c);
    add(u,y+.44,.84,pitch*.85,.86,.07,0x3e9681);
   }
  }else{
   // Only the western section of the ochre frontage has visible panels.
   for(let j=0;j<Math.min(columns,4);j++){
    const u=pitch*(j+.5),y=rows[1].y;
    add(u,y,.16,pitch-.38,1.82,.1,frame);
    add(u,y,.24,pitch-.52,1.7,.08,j===1?0x669dc1:0x467fa6);
    add(u,y,.3,.08,1.7,.08,frame);
    if(j%2===0)cooler(u,y-1.18);
   }
  }
  return parts;
 }
 if(building.id==='1170406862'&&(start===0||start===1||start===2)){
  // Dark mullions divide the blue glazed bands over Diamond Dental.
  const bays=Math.round(length/2.9);
  const span=length/bays;
  for(const [i,row] of rows.entries()){
   if(!i)continue;
   band(row.y,.12,2.99,.08,i===4?glass:0x508aa3);
   band(row.y-1.52,.18,.22,.23,metal);
   for(let j=0;j<=bays;j++)add(.07+j*(length-.14)/bays,row.y,.2,.11,3.1,.09,metal);
   if(i<4){
    // Frosted panels alternate with the upper glazing.
    for(let j=0;j<bays;j++)add((j+.5)*span,row.y-.07,.19,span-.2,1.86,.04,
     [0x79b3c2,0x9dcdd2,0x6ba5bd][(i+j)%3]);
   }
  }
  band(building.h-.09,.21,.23,.42,metal);
  return parts;
 }

 let bays,balustrade;
 if(building.id==='1170406861'&&start===1){
  // Shops and academy share the first two levels on this side.
  bays=[.12,.32,.51,.72,.87];
  balustrade=0xd18ea6;
 }else if(building.id==='1170406860'&&start===3){
  bays=[.18,.81];
  balustrade=0x709e88;
 }else if(building.id==='1170406859'&&start===5){
  bays=[.26,.77];
  balustrade=0xc98ba2;
 }else return parts;

 const width=Math.min(length*.4,4.2);
 const first=building.id==='1170406861'?2:1;
 band(building.h-.1,.11,.15,.24,frame);
 for(let i=first;i<rows.length;i++){
  const floor=rows[i].y-1.52;
  for(const [j,f] of bays.entries()){
   const u=f*length;
   const closed=i===rows.length-1||((i+j)%3===0);
   add(u,floor,.43,width,.14,.88,frame);
   add(u,floor+.5,.86,width,.91,.10,balustrade);
   for(const direction of [-1,1])add(u+direction*(width/2-.06),floor+.5,.44,.12,.88,.84,balustrade);
   add(u,floor+.99,.87,width,.06,.12,closed?frame:metal);
   if(closed){
    add(u,floor+1.98,.82,width-.1,1.94,.07,glass);
    for(let k=0;k<5;k++)add(u+(k-2)*(width-.12)/4,floor+1.98,.88,.055,1.98,.075,frame);
    add(u,floor+2.58,.88,width,.061,.08,frame);
    add(u,floor+2.98,.46,width,.13,.93,frame);
   }
  }
 }
 return parts;
}
