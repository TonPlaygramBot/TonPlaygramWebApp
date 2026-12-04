import {wallWorldMask} from './perimeterWallCore.mjs';

// Photo-reviewed public roadside run. OSM way 1302765837 belongs to this
// authored visual rather than any bulk perimeter-boundary layer (ODbL-1.0).
export const SELITE_RAIL_WAY=1302765837;
const metre=111320,lonScale=metre*Math.cos(41.3275*Math.PI/180);
const project=(lat,lon)=>Object.freeze([(lon-19.8188)*lonScale,(41.3275-lat)*metre]);
const start=project(41.3127418,19.7639714),end=project(41.312624,19.7636763);
export const SELITE_RAIL_CENTRE=Object.freeze([(start[0]+end[0])/2,(start[1]+end[1])/2]);
export const SELITE_RAIL_DEPTH=.16;
const length=Math.hypot(end[0]-start[0],end[1]-start[1]);
const at=t=>[start[0]+(end[0]-start[0])*t,start[1]+(end[1]-start[1])*t];
export function seliteRailingPanels(world,blocked){
 if(!wallWorldMask(world)(start,end,SELITE_RAIL_DEPTH))return [];
 // Sample with the exclusion padded by half the worst sample interval, so
 // a track ribbon between consecutive samples cannot sneak into the footprint.
 const checks=Math.ceil(length/.4);
 for(let i=0;blocked&&i<=checks;i++){
  const [x,z]=at(i/checks);
  if(blocked(x,z,SELITE_RAIL_DEPTH/2+.25))return [];
 }
 const n=Math.ceil(length/2.24);
 return Array.from({length:n},(_,i)=>({a:at(i/n),b:at((i+1)/n),length:length/n,terminal:i===n-1}));
}

// Square posts, two horizontal rails, and slimmer diagonals. No historic
// proprietary model, copied texture, or geometry traced from photographs.
export function selitePanelParts(length,terminal){
 const e=.018,post=.036,w=length-2*e;
 const parts=[
  {x:e,y:.38,w:post,h:.76,d:.064,r:0,tint:0x4b5f4e},
  {x:length/2,y:.70,w,h:.031,d:.043,r:0,tint:0x485e4e},
  {x:length/2,y:.17,w,h:.026,d:.039,r:0,tint:0x556653}
 ];
 const span=w-.09,r=Math.atan2(.49,span),brace=Math.hypot(span,.49);
 for(const sign of [1,-1])parts.push({x:length/2,y:.435,w:brace,h:.023,d:.028,r:sign*r,tint:0x50684f});
 if(terminal)parts.push({x:length-e,y:.38,w:post,h:.76,d:.064,r:0,tint:0x4b5f4e});
 return parts;
}
