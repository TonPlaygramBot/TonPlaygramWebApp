import {spatialIndex} from '../tirana-city-completion/placementCore.mjs';
import {footprint,touchesCrossing} from './nodeZebras.mjs';
import {PRIORITY_APPROACHES} from './priorityData.mjs';

const bounds=c=>{
 const radius=c.length+c.half+.4;
 return [c.x-radius,c.z-radius,c.x+radius,c.z+radius];
};
function roadArea(r){
 const x=r.b[0]-r.a[0],z=r.b[1]-r.a[1],d=Math.hypot(x,z);
 if(!d)return;
 return {x:(r.a[0]+r.b[0])/2,z:(r.a[1]+r.b[1])/2,dx:x/d,dz:z/d,length:d/2+.06,half:r.w/2};
}
const surface=r=>!r.bridge&&!r.tunnel&&Number(r.layer??r.tags?.layer??0)===0;
const restricted=v=>v==='private'||v==='no';

// STOP and give-way controls already have physical plates. Paint belongs
// only on a unique incoming arm, checked against the archive AND its plate.
// No placement inference from a neighbouring road or the nearest waypoint.
export function priorityMarks({fixtures,arrows=[],cycles=[],rows=PRIORITY_APPROACHES},near,zones,blocked){
 const signs=new Map();
 for(const f of fixtures)if(f.kind==='stop'||f.kind==='give_way')signs.set(f.id,f);
 const protectedAreas=[...zones];
 for(const arrow of arrows)protectedAreas.push(footprint({...arrow,w:1.1,d:3.5}));
 for(const s of cycles){
  const area=roadArea({...s,w:s.width});
  if(area)protectedAreas.push(area);
 }
 const nearby=spatialIndex(protectedAreas,bounds,24);
 const result=[];
 for(const [node,way,previous,kind] of rows){
  const f=signs.get('node/'+node);
  if(!f||!f.point||f.kind!==kind)continue;
  const [x,z]=f.point;
  const roads=near(x,z,9).filter(surface);
  const arms=roads.filter(r=>!r.walk&&!r.cycle&&(r.nodeA===node||r.nodeB===node));
  if(arms.length!==2||arms.some(r=>r.way!==way))continue;
  const r=arms.find(r=>r.nodeA===previous||r.nodeB===previous);
  if(!r||r.w<3||r.w>10||r.tags?.surface!=='asphalt'||r.tags.covered==='yes'||
   r.tags.junction||r.tags.lane_markings==='no'||restricted(r.access??r.tags.access)||
   restricted(r.motorVehicle??r.tags.motor_vehicle))continue;
  const start=r.nodeA===node,p=start?r.a:r.b,q=start?r.b:r.a;
  if(p[0]!==x||p[1]!==z)continue;
  const run=Math.hypot(q[0]-x,q[1]-z);
  if(run<4.65)continue;
  const dx=(q[0]-x)/run,dz=(q[1]-z)/run;
  // dx,dz point upstream towards the approaching viewer. The right edge
  // for approaching traffic is therefore (dz,-dx).
  const offset=(f.x-x)*dz-(f.z-z)*dx;
  if(offset<r.w/2||offset>r.w/2+2.2||Math.sin(f.yaw)*dx+Math.cos(f.yaw)*dz<.98)continue;
  const single=r.oneway===true;
  if(single&&(r.tags.oneway==='-1'?!start:start))continue;
  // Skip unverified lane splits. Use only the incoming half on two-way
  // streets. Even the narrowest word must have room for its side margins.
  if(Number(r.tags.lanes)>(single?1:2)||(!single&&r.tags.lanes==='1'))continue;
  const lane=single?r.w:r.w/2;
  if(lane<2.6||lane>6.4)continue;
  const side=single?0:lane/2,depth=3.84;
  const mark={kind:kind==='stop'?'stop-stencil':'yield-stencil',node,evidence:'osm-node:'+node,
   x:x+dx*2.46+dz*side,z:z+dz*2.46-dx*side,w:lane-.72,d:depth,yaw:Math.atan2(dx,dz)};
  const pad=Math.hypot(mark.w,mark.d)/2;
  if(blocked(mark.x,mark.z,pad)||nearby(mark.x,mark.z,pad).some(c=>touchesCrossing(c,mark,.24)))continue;
  if(roads.some(other=>{
   if(other===r||other.walk&&other.tags?.footway!=='crossing'&&!other.cycle)return false;
   const c=roadArea(other);
   return c&&touchesCrossing(c,mark,.2);
  }))continue;
  if(result.some(m=>Math.hypot(m.x-mark.x,m.z-mark.z)<8&&touchesCrossing(footprint(m),mark,.4)))continue;
  result.push(mark);
 }
 return result;
}
