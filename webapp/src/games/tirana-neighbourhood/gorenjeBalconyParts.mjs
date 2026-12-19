import {GORENJE_UPPER_ID,PETRO_GAP_UPPER_ID} from '../tirana-tabakeve/petroGorenjeUpperParts.mjs';
// Matte ochre apron above Petro Nini's retail row (IrdiIs Panoramax,
// 27 February and 4 March 2026). The slab below stays pale concrete.
const PETRO_OCHRE_APRON=0xc9ae7b;
// Street-facing balcony rhythm observed in the public panorama. These are
// authored visual dimensions. Keep this separate from terrain and collision.
export function gorenjeBalconyParts(building, edge, rows, reviewedPaintResponse=false) {
 if (![GORENJE_UPPER_ID,PETRO_GAP_UPPER_ID].includes(String(building.id))||building.sourceBuildingId!=='1227869699'||
     edge.nz>-.9||edge.length<9||!rows.length) return [];
 const parts=[];
 const apron=reviewedPaintResponse?PETRO_OCHRE_APRON:0xd8cbaa;
 const w=Math.min(3.05,edge.length*.24);
 const add=(u,y,z,width,h,d,color)=>parts.push({u,y,z,w:width,h,d,color});
 for(const [i,row] of rows.entries()){
  const deck=row.y-row.height*.57;
  for(const [j,f] of [.27,.73].entries()){
   const u=f*edge.length;
   const closed=(i+j*2)%5===1||(i+j*2)%5===2;
   add(u,deck,.46,w,.17,.92,0xd6cbb0);
   add(u,deck+.40,.90,w,.63,.10,apron);
   for(const sign of [-1,1]){
    add(u+sign*(w/2-.06),deck+.40,.46,.12,.63,.86,apron);
   }
   if(closed){
    add(u,deck+1.18,.89,w-.16,.89,.035,0x547183);
    for(const k of [-1,0,1])add(u+k*(w-.16)/2,deck+1.18,.92,.045,.93,.05,0xdadcd5);
    add(u,deck+1.64,.92,w,.055,.05,0xdadcd5);
   }else{
    add(u,deck+.77,.92,w,.045,.055,0x4d5148);
    for(const k of [-.44,0,.44])add(u+k*w,deck+.67,.92,.035,.20,.035,0x4d5148);
   }
  }
 }
 return parts;
}
