import clipping from 'polygon-clipping';
import {roadRing} from '../tirana-environment/roadSurfaceCore.mjs';
import {bounds,inside} from '../tirana-city-completion/placementCore.mjs';
import {segmentDistance} from '../tirana-city-source/sourceCore.mjs';

// Both groups use archived ODbL objects. These assets are newly authored,
// not photographs. The slot boundaries leave the active Avni Rustemi
// reconstruction and its planned parking entrances deliberately untouched.
export const MARKET_SETT_ID='way/480510821';
export const MARKET_ACTIVE_APPROACH_LIMIT=-271;
export const OLD_TOWN_FURNITURE_BOUNDS=Object.freeze([195,-219,306,-106]);
export const OLD_TOWN_FURNITURE_SOURCE='© OpenStreetMap contributors, ODbL-1.0';

const roadTypes=r=>!r.bridge&&!r.tunnel&&Number.isFinite(r.w);
const openedBox=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
const area=r=>Math.abs(r.reduce((acc,p,i)=>{const q=r[(i+1)%r.length];return acc+p[0]*q[1]-q[0]*p[1];},0))*.5;
const fPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const ringOK=r=>Array.isArray(r)&&r.length>=3&&r.every(fPoint);
const snap=q=>q.map(n=>Math.round(n*1000)/1000);
const snapRing=r=>r.map(snap);
const roadBounds=r=>bounds([r.a,r.b]);
const itemClear=(x,z,range,roads,buildings)=>{
 if(roads.some(r=>segmentDistance(x,z,r.a,r.b)<range+(r.walk?.54:r.w/2+.48)))return false;
 return !buildings.some(b=>inside(x,z,b.p,b.holes)||b.p.some((p,i)=>segmentDistance(x,z,p,b.p[(i+1)%b.p.length])<range+.16));
};
export function oldTownRacks(world,places,blocked=()=>false){
 const [xmin,zmin,xmax,zmax]=OLD_TOWN_FURNITURE_BOUNDS,zone=[xmin-5,zmin-5,xmax+5,zmax+5];
 const roads=world.roads.filter(r=>roadTypes(r)&&openedBox(roadBounds(r),zone));
 const buildings=world.buildings.filter(b=>ringOK(b.p)&&openedBox(bounds(b.p),zone));
 const result=[];
 for(const p of places){
  if(p.type&&p.type!=='node'||!/^node\/\d+$/.test(p.id)||!fPoint(p.point))continue;
  const [x,z]=p.point;if(x<xmin||x>xmax||z<zmin||z>zmax)continue;
  const t=p.tags??{};
  if(t.amenity!=='bicycle_parking'||t.access!=='yes'||t.covered!=='no'||t.bicycle_parking!=='stands')continue;
  const capacity=/^\d+$/.test(t.capacity)&&Number(t.capacity)>0?Number(t.capacity):null;
  // Do not assign stand count on unknown capacity or infer wall supports.
  if(!capacity)continue;
  const count=Math.min(6,Math.ceil(capacity/2)),halfWidth=(count-1)*.49/2+.07,halfDepth=.39;
  const nearest=roads.filter(r=>r.name&&!r.walk).sort((a,b)=>segmentDistance(x,z,a.a,a.b)-segmentDistance(x,z,b.a,b.b))[0];
  if(!nearest)continue;
  const yaw=Math.atan2(nearest.a[1]-nearest.b[1],nearest.b[0]-nearest.a[0]);
  if(blocked(x,z,Math.hypot(halfWidth,halfDepth)+.25))continue;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  if(![-1,0,1].every(k=>itemClear(x+k*halfWidth*c,z-k*halfWidth*s,halfDepth,roads,buildings)))continue;
  if(result.some(o=>Math.hypot(o.x-x,o.z-z)<2.3))continue;
  result.push({id:p.id,x,z,yaw,count,capacity,source:'https://www.openstreetmap.org/'+p.id});
 }
 return result;
}
const rectangle=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d]];
export function marketSettPolygons(world,features,track){
 const source=features.find(p=>p.id===MARKET_SETT_ID&&p.tags?.amenity==='marketplace'&&p.tags?.surface==='sett');
 if(!source||!ringOK(source.p))return [];
 const bb=bounds(source.p);
 if(bb[2]<415||bb[0]>560||bb[3]<-390||bb[1]>MARKET_ACTIVE_APPROACH_LIMIT)return [];
 // Work on north market approaches only. Do not infer a completed plaza
 // or terrain over the underground garage from the construction drawings.
 const keep=rectangle(bb[0]-1,bb[1]-1,bb[2]+1,MARKET_ACTIVE_APPROACH_LIMIT);
 const maskBounds=bounds(keep),near=r=>ringOK(r)&&openedBox(bounds(r),maskBounds);
 const roads=world.roads.filter(r=>!r.walk&&!r.tunnel&&Number.isFinite(r.w)&&openedBox(roadBounds(r),[bb[0]-25,bb[1]-25,bb[2]+25,MARKET_ACTIVE_APPROACH_LIMIT+25]));
 const masks=roads.map(r=>roadRing(r,r.w+1.0,.43)).filter(near).map(r=>[snapRing(r)]);
 for(const b of world.buildings){
  if(near(b.p))masks.push([snapRing(b.p)]);
 }
 if(track?.points?.length>=2){
  const points=track.points,xy=p=>Array.isArray(p)?p:[p.x,p.z];
  for(let i=0;i<points.length;i++){
   const p=points[i],q=points[(i+1)%points.length],a=xy(p),b=xy(q),w=Math.max(track.width,p.width??0,q.width??0);
   if(!fPoint(a)||!fPoint(b)||!Number.isFinite(w)||w<=0)return [];
   const r=roadRing({a,b},w+2.4,.6);
   if(near(r))masks.push([snapRing(r)]);
  }
 }
 try{
  let out=clipping.intersection([source.p,...(source.holes||[])].map(snapRing),[keep]);
  for(const mask of masks){if(!out.length)break;out=clipping.difference(out,mask);}
  return out.filter(p=>area(p[0])-p.slice(1).reduce((n,r)=>n+area(r),0)>=.35);
 }catch{return [];}
}
