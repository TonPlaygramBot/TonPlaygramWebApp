import {distance,spatialIndex} from '../tirana-city-completion/placementCore.mjs';
import {reviewedCafeAwning} from './outdoorCafeCore.mjs';
import {shopRoom} from './shopWindows.mjs';

const paths=new WeakMap();
function walkIndex(roads){
  if(!paths.has(roads)){
    const at=spatialIndex(roads.filter(r=>r.walk&&!r.bridge&&!r.tunnel),({a,b,w=2.4})=>[
      Math.min(a[0],b[0])-w/2,Math.min(a[1],b[1])-w/2,
      Math.max(a[0],b[0])+w/2,Math.max(a[1],b[1])+w/2]);
    paths.set(roads,at);
  }
  return paths.get(roads);
}

// This is original set dressing. Keep existing outdoor seating, photo-reviewed
// awnings and shallow inserts untouched. Never put a counter across a door.
export function coffeeCounters(stores,{clear,blocked,avoid,walks}){
  const sites=new Map();
  const pathsAt=walkIndex(walks);
  for(const store of stores){
    const room=shopRoom(store);
    if(!room || room.tile>5 || store.width<4.2 || store.terrace || store.shallowMount ||
       reviewedCafeAwning(store) || ![store.width,store.x,store.z,store.yaw].every(Number.isFinite))continue;
    const yaw=store.yaw,c=Math.cos(yaw),s=Math.sin(yaw),center=-store.width*.17;
    const at=(u,d)=>({x:store.x+(center+u)*c+d*s,z:store.z-(center+u)*s+d*c});
    const point=at(0,.81);
    if(avoid(point.x,point.z,1.25) || blocked?.(point.x,point.z,1.25) ||
       [...sites.values()].some(q=>Math.hypot(q.x-point.x,q.z-point.z)<2.6))continue;
    // The five overlapping disks enclose all furniture. A second row
    // reserves an unobstructed strip across the front of the display.
    let fits=true;
    for(const u of [-.9,-.45,0,.45,.9]){
      const near=at(u,.81);
      if(!clear(near,.56) || !clear(at(u,2),.73) ||
         pathsAt(near.x,near.z,.56).some(r=>distance([near.x,near.z],r.a,r.b)<.56+(r.w??2.4)/2)){
        fits=false;
        break;
      }
    }
    if(fits)sites.set(store.id,{...point,center,bakery:room.tile>=4});
  }
  return sites;
}

// Slim textile valances and a brass display rail fit inside the original
// window frame even on the shallow inserts beside narrow lanes.
export function counterTrim(store,plan,counter){
  const pane=plan.panes[0],depth=store.shallowMount ? .62 : 1;
  const parts=[];
  const edge=(color,x,y,w,h,z=.299,d=.012)=>parts.push({shape:'box',color,p:[x,y,z*depth],s:[w,h,d*depth]});
  const x=pane.x,w=pane.w-.10,cloth=[0x174841,0x9f4438,0x514a36,0x31536a,0x975125,0x965973][plan.tile];
  edge(cloth,x,2.505,w,.195);
  edge(0xe3c899,x,2.425,w,.017,.308);
  for(let j=0;j<7;j++)edge(0xeee2c8,x+w*(j-3)/7,2.507,w*.059,.189,.307,.004);
  if(!counter){
    edge(0x714730,x,.39,w,.32);
    for(let j=0;j<8;j++)edge(0xa9754b,x+w*(j-3.5)/8,.39,w*.096,.31,.312);
    edge(0xdcba74,x,.555,w,.022,.315);
  }
  return parts;
}
