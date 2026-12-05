import {facadeEdges,segmentDistance} from '../tirana-city-source/sourceCore.mjs';

const HOST='651919189';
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
  [east,.81,2.55,.10,1.40,'Celular.al',0x264957,0xe9f3f4],
  [east,.49,3.12,.08,1.23,'BYREKTORE',0xb4a99a,0x203e48],
  [east,.49,3.30,1.45,1.70,'CENTURY 21 WEST',0x292725,0xf1e6c7],
  [east,.17,2.66,.72,2.25,'AKUAREL',0x585150,0xf0e7db],
  [west,.69,3.12,1.45,1.64,'WESTERN UNION',0x292928,0xffda50],
  [west,.69,3.00,.08,1.23,'SWISS ECO CLEANING',0x2d4953,0xf1f7f5],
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

// Independent, approximate tread profiles near the retained wall. The lower
// entry is recessed relative to the local visual apron, not below the game
// terrain; this art does not register a walkable stair/door or cut the street.
export function petroMarketSteps(bay){
 if(String(bay?.buildingId)!==HOST)return [];
 const lower=bay.elevation==='basement',upper=bay.elevation==='upper'||bay.elevation==='raised';
 if(!lower&&!upper)return [];
 const w=Math.min(1.28,bay.width*.40),x=(lower?.24:-.24)*bay.width;
 const accessible=bay.name==='AKUAREL'&&upper;
 const inner=accessible?.40:0,outer=accessible?.98:.91;
 const start=lower?bay.base:accessible?.08:.05,end=lower?.64:bay.base;
 const rise=end-start,count=Math.max(3,Math.ceil(rise/.20)),run=(outer-inner)/count;
 return Array.from({length:count},(_,i)=>{
  const top=start+rise*(i+1)/count;
  return {x,z:lower?inner+run*(i+.5):outer-run*(i+.5),w,depth:run+.008,top,direction:lower?'down':'up'};
 });
}
