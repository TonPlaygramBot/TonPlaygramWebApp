import {distance,inside,spatialIndex} from '../tirana-city-completion/placementCore.mjs';
import {staticRoadBends,roadRing} from '../tirana-environment/roadSurfaceCore.mjs';
import {roadsNear} from '../tiranastreets/shared/streetLayout.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {retailDoor} from './streetModels.mjs';

// Leave the inner 1.20 m of the attached pavement clear beyond the asphalt
// clipping mask, including mitred corners. A wide outer margin may still
// accommodate a table. The existing separate footway checks stay in force.
const strips=new WeakMap();
let bends;
export function curbConflict(x,z,radius){
 bends??=staticRoadBends(WORLD.roads);
 for(const road of roadsNear(x,z)){
  if(road.bridge||road.tunnel)continue;
  if(!strips.has(road))strips.set(road,roadRing(road,road.w+.04+2*1.2,.1,bends));
  const p=strips.get(road);
  if(p&&(inside(x,z,p)||p.some((a,i)=>distance([x,z],a,p[(i+1)%p.length])<radius)))return true;
 }
 return false;
}

// Cover the visible doorway in each kit. The regional
// glTF uses a 1.04 m offset in a 4 m insert (see shopWindows.mjs). Arterial
// inserts centre their door between two fixed display windows.
export function terraceClearance(stores,arterial,regional){
 const entries=[];
 const fronts=new Map(),awnings=new Map();
 function add(site,offset){
  if(site.kind==='building-sign'||site.kind==='fuel-sign')return;
  const {x,z,yaw}=site;
  if(![x,z,yaw,offset].every(Number.isFinite))return;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const at=d=>[x+c*offset+s*d,z-s*offset+c*d];
  entries.push({a:at(.22),b:at(2.65)});
  fronts.set(site.id,site);
 }
 for(const s of regional){
  add(s,s.width*1.04/4);
  if(s.model==='cafe')awnings.set(s.id,1.535); // cafeKitCover, including the rear mount
 }
 for(const s of arterial)add(s,0);
 for(const s of stores){
  add(s,s.visualStyle||s.facadeEntrance?0:retailDoor(s).doorX);
  if(!s.shallowMount&&!s.visualStyle&&['cafe','restaurant','bar','pub','fast_food','bakery'].includes(s.kind))
   awnings.set(s.id,1.175);
 }
 // At the wall canopy's 2.58 m lower edge the wider parasol ribs span
 // about 54 cm from the support. Include clearance for the deck and slope.
 // A table can keep both of its seats even without a second roof.
 function underAwning({id,x,z}){
  const depth=awnings.get(id),f=fronts.get(id);
  if(!depth||!f)return false;
  const c=Math.cos(f.yaw),s=Math.sin(f.yaw);
  const u=Math.abs((x-f.x)*c-(z-f.z)*s),v=(x-f.x)*s+(z-f.z)*c;
  return v>=0&&Math.hypot(Math.max(0,u-f.width/2),Math.max(0,v-depth))<.75;
 }
 const nearby=spatialIndex(entries,({a,b})=>[
  Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])
 ],12);
 function blocked(x,z,radius){
  return curbConflict(x,z,radius)||nearby(x,z,radius+.6).some(({a,b})=>distance([x,z],a,b)<radius+.6);
 }
 function matches(id,host,x,z,yaw){
  const f=fronts.get(id);
  return !!f&&f.buildingId===host&&f.x===x&&f.z===z&&f.yaw===yaw;
 }
 return {blocked,matches,underAwning};
}
