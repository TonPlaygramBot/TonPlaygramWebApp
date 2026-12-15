import {facadeEdges,segmentDistance} from '../tirana-city-source/sourceCore.mjs';

const HOST='651919189';
export const PETRO_VJOSA_ID='node/12412793811';
const VJOSA_EDGE=[[926.57,218.42],[947.65,212.63]];
const RECESSED_APRON=.64;
// Art datum relative to each bay's approach; no measured pavement elevations.
const MATCHED_RECESSED_THRESHOLD=.22;
const EAST=[[902.51,224.17],[914.88,223.64]];
const WEST=[[892.98,226.22],[902.51,224.17]];
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const onEdge=(e,[a,b])=>(same(a,e.a)&&same(b,e.b))||(same(a,e.b)&&same(b,e.a));

/**
 * Original art on the retained street-facing OSM walls opposite Big Market.
 * Side and order from the reviewed frontage, dimensions and exact bay
 * offsets authored, not surveyed. No walkable or subsurface geometry.
 */
export function petroMarketRow(world) {
 const host=world.buildings.find(b=>String(b.id)===HOST);
 if(!host?.p||host.h<3.18)return [];
 const edges=facadeEdges(host.p);
 const east=edges.find(e=>onEdge(e,EAST)),west=edges.find(e=>onEdge(e,WEST));
 if(!east||!west||east.nz>-.9||west.nz>-.9)return [];
 const roads=world.roads.filter(r=>r.way==='174365983'&&!r.walk);
 const rows=[
  [east,.81,2.55,.22,1.40,'Celular.al',0x264957,0xe9f3f4],
  // Leave the same 2 cm fascia break as the adjacent stacked shops.
  [east,.49,3.12,MATCHED_RECESSED_THRESHOLD,1.56,'BYREKTORE',0x090c14,0x6cdbff],
  [east,.49,3.30,1.80,1.35,'CENTURY 21 WEST',0x292725,0xf1e6c7],
  [east,.17,2.66,.72,2.25,'AKUAREL',0x585150,0xf0e7db],
  [west,.69,3.12,1.45,1.64,'WESTERN UNION',0x292928,0xffda50],
  [west,.69,3.00,.20,1.23,'SWISS ECO CLEANING',0x2d4953,0xf1f7f5],
 ];
 return rows.flatMap(([e,t,width,base,height,name,fascia,lettering])=>{
  // t is measured west to east independently of polygon winding.
  const [a,b]=e.a[0]<e.b[0]?[e.a,e.b]:[e.b,e.a];
  if(width/2+.08>Math.min(t,1-t)*e.length)return [];
  const wx=a[0]+(b[0]-a[0])*t,wz=a[1]+(b[1]-a[1])*t;
  const x=wx+e.nx*.04,z=wz+e.nz*.04;
  const half=width/2,reachable=roads.some(r=>segmentDistance(x,z,r.a,r.b)<14);
  if(!reachable||roads.some(r=>[-half,0,half].some(u=>
   segmentDistance(x+Math.cos(e.yaw)*u+e.nx*1.03,z-Math.sin(e.yaw)*u+e.nz*1.03,r.a,r.b)<r.w/2+1.25)))return [];
  return [{name,x,z,y:base+height/2,yaw:e.yaw,width,base,height,fascia,lettering,
   elevation:base>1?'upper':base>.5?'raised':'basement',buildingId:HOST,approximate:true}];
 });
}

/** March 2026 exterior photo: stairs down to black-framed glazing and a warm
 * RESTORANT VJOSA fascia. Place it using the mapped restaurant node and the
 * retained OSM host edge only; never create an entrance or underground void. */
export function petroVjosaBay(world) {
 const host=world.buildings.find(b=>String(b.id)===HOST);
 const tenant=world.storefronts?.find(s=>s.id===PETRO_VJOSA_ID&&s.kind==='restaurant'&&String(s.buildingId)===HOST);
 if(!tenant?.point?.every(Number.isFinite)||!host?.p||host.h<3.18)return null;
 const e=facadeEdges(host.p).find(edge=>onEdge(edge,VJOSA_EDGE));
 if(!e||e.nz>-.9)return null;
 const [px,pz]=tenant.point;
 const u=(px-e.a[0])*e.ux+(pz-e.a[1])*e.uz;
 const width=4.2,base=MATCHED_RECESSED_THRESHOLD,height=2.08;
 if(u<width||u>e.length-width||segmentDistance(px,pz,e.a,e.b)>3)return null;
 const x=e.a[0]+e.ux*u+e.nx*.04,z=e.a[1]+e.uz*u+e.nz*.04;
 const roads=world.roads.filter(r=>r.way==='174365983'&&!r.walk);
 if(!roads.some(r=>segmentDistance(x,z,r.a,r.b)<14)||roads.some(r=>[-width/2,0,width/2].some(s=>
  segmentDistance(x+e.ux*s+e.nx*1.03,z+e.uz*s+e.nz*1.03,r.a,r.b)<r.w/2+1.25)))return null;
 return {name:'RESTORANT VJOSA',x,z,y:base+height/2,yaw:e.yaw,width,base,height,
  fascia:0x211e1a,lettering:0xffdb9b,elevation:'basement',buildingId:HOST,sourceId:PETRO_VJOSA_ID,approximate:true};
}

// Independent, approximate tread profiles near the retained wall. The lower
// entry is recessed relative to the local visual apron, not below the game
// terrain; this art does not register a walkable stair/door or cut the street.
export function petroMarketSteps(bay){
 if(String(bay?.buildingId)!==HOST)return [];
 const lower=bay.elevation==='basement',upper=bay.elevation==='upper'||bay.elevation==='raised';
 if(!lower&&!upper)return [];
 // Viewed from the street, local +X is on the right. The photographs
 // show a broad stairwell LEFT of the narrow office flight. Keep the
 // downhill treads behind a flush approach lip, visible from above only.
 const bakery=lower&&bay.name==='BYREKTORE';
 const office=upper&&bay.name==='CENTURY 21 WEST';
 if(bakery||office){
  const x=bakery?-.47:1.085,w=bakery?1.96:.88;
  const count=bakery?6:10,inner=bakery?.565:.462,outer=.96;
  // Compress the hidden drop above the existing sidewalk mesh. A full
  // basement depth here would read as an exterior wall across the door.
  const from=bakery?bay.base:.08,to=bakery?.36:bay.base;
  const run=(outer-inner)/count;
  return Array.from({length:count},(_,i)=>({
   x,w,z:bakery?inner+run*(i+.5):outer-run*(i+.5),depth:run,
   top:i===count-1?to:from+(to-from)*(i+1)/count,
   direction:bakery?'down':'up'
  }));
 }
 const vjosa=bay.sourceId===PETRO_VJOSA_ID;
 const w=vjosa?bay.width*.70:Math.min(1.28,bay.width*.40),x=vjosa?0:(lower?.24:-.24)*bay.width;
 const accessible=bay.name==='AKUAREL'&&upper;
 const inner=accessible?.40:0,outer=accessible?.98:.91;
 const start=lower?bay.base:accessible?.08:.05,end=lower?RECESSED_APRON:bay.base;
 const rise=end-start,count=Math.max(3,Math.ceil(rise/.20)),run=(outer-inner)/count;
 return Array.from({length:count},(_,i)=>{
  const top=i+1===count?end:start+rise*(i+1)/count;
  return {x,z:lower?inner+run*(i+.5):outer-run*(i+.5),w,depth:run+.008,top,direction:lower?'down':'up'};
 });
}
