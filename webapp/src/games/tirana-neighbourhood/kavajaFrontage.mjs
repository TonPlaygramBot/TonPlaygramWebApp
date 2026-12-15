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
