import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';

const anchors=Object.freeze([
 // The Petro Nini storefront podium and taller wing are separate mapped shells.
 {id:'620369881',levels:9,label:'Petro Nini / Dalip Zavalani',towards:[958,218],finish:0xc8b9a5,trim:0xe0d8c9},
 {id:'736721581',levels:10,label:'Todi Shkurti 2',towards:[1202,204],finish:0xc4c5be,trim:0xdddcd2},
 {id:'682723386',levels:11,label:'Todi Shkurti 4',towards:[1203,240],finish:0xcbc4b6,trim:0xe7decf},
 {id:'548100908',levels:9,label:'Kompleksi Grand',towards:[1462,414],finish:0xc7b8a7,trim:0xe5dbca},
 // Street-facing directions projected from retained OSM centerline segments.
 // Finishes below are original neighborhood typology, not house surveys.
 {id:'548010392',levels:2,label:'Todi Shkurti 52',towards:[1605.47,419.47],finish:0x948b7b,trim:0xd6ccb9,lowRise:true},
 {id:'548611500',levels:2,label:'Todi Shkurti 53',towards:[1608.64,418.10],finish:0x8c877e,trim:0xcfc5b3,lowRise:true},
]);
/** Retain the existing OSM footprint and height. Choose only existing edges
 * facing the street-side reference point; exact trim and bay finish are art. */
export function petroTodiBlockFacades(buildings) {
 const wanted=new Set(anchors.map(a=>a.id));
 const byId=new Map();
 for(const b of buildings){const id=String(b.id);if(wanted.has(id))byId.set(id,b);}
 return anchors.flatMap(anchor=>{
  const b=byId.get(anchor.id);
  if(!b?.p?.length||Number(b.tags?.['building:levels'])!==anchor.levels||!Number.isFinite(b.h))return [];
  const edges=facadeEdges(b.p).filter(e=>{
   const dx=anchor.towards[0]-e.x,dz=anchor.towards[1]-e.z;
   return e.length>=(anchor.lowRise?4.5:7)&&Math.hypot(dx,dz)<85&&e.nx*dx+e.nz*dz>4;
  });
  const edge=edges.sort((a,b)=>b.length-a.length)[0];
  return edge?[{...anchor,x:edge.x,z:edge.z,h:b.h,edge}]:[];
 });
}
export function petroTodiBlockParts(block) {
 const {id,edge:e,h,levels,finish,trim}=block;
 const result=[];
 const box=(s,y,w,hh,d,color,offset)=>result.push({
  x:e.a[0]+e.ux*s+e.nx*offset,z:e.a[1]+e.uz*s+e.nz*offset,
  y,w,h:hh,d,color,yaw:e.yaw,buildingId:id,model:'box',
 });
 if(block.lowRise){
  // Close-to-wall plinth and shallow plaster/cornice details. Do not add
  // boundary walls, windows, doors or colliders from the panorama.
  box(e.length/2,.29,e.length-.36,.44,.10,finish,.075);
  box(e.length/2,h/2,e.length-.48,.13,.09,trim,.074);
  box(e.length/2,h-.26,e.length-.34,.18,.12,trim,.082);
  return result;
 }
 const floor=h/levels;
 if(id==='620369881'&&levels===9&&e.length>=8){
  // July street reference distinguishes ochre-faced enclosed balconies and
  // pale window frames from the flat commercial level. Retained host/width
  // and floor count drive the game mesh; all trim dimensions are original art.
  const width=Math.min(2.8,e.length*.27), pale=0xdedbd0;
  for(let i=2;i<levels;i++){
   const y=i*floor;
   for(const u of [.23,.72].map(f=>e.length*f)){
    box(u,y+.18,width,.28,.12,0xcbb173,.18);
    box(u,y+.64,width,.63,.075,0xbca46d,.166);
    const pane=i%3===0?0x758b9a:0x506b7b;
    box(u,y+1.37,width, .86,.055,pane,.178);
    for(const dx of [-width*.48,0,width*.48]) box(u+dx,y+1.37,.06,.88,.045,pale,.212);
    box(u,y+1.81,width,.055,.045,pale,.207);
   }
  }
  box(e.length/2,h-.38,e.length-.34,.26,.17,trim,.12);
  return result;
 }
 // Base glass remains in the existing facade layer. These lightweight bands
 // and panels are external architectural trim, not another shell or collider.
 for(let i=1;i<levels;i++){
  const y=i*floor;
  box(e.length/2,y,e.length-.36,.16,.14,trim,.11);
  for(const frac of [.24,.72]){
   box(e.length*frac,y+.77,.32,1.32,.11,finish,.11);
  }
 }
 box(e.length/2,h-.38,e.length-.34,.26,.17,trim,.12);
 return result;
}
