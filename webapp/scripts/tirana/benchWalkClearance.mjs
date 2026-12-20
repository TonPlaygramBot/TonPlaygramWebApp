// Offline only. The original seat compiler guards driveable strips but allows
// pedestrian paths. Keep a continuous 1.2 m centre there, and the same inner
// curb strip as PublicRackClearance on supported sidewalk sides.
import {bounds,inside,spatialIndex} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {rackIntersectsSegment} from '../../src/games/tirana-environment/kavajaRacks.mjs';
import {roadRing,roadBendCaps,generatedPavingRing} from '../../src/games/tirana-environment/roadSurfaceCore.mjs';
import {pavementFrame} from '../../src/games/tirana-environment/pavementFinish.mjs';
import {reviewedSurface} from '../../src/games/tirana-environment/reviewedSurface.mjs';

export function benchBody([id,x,z,yaw,width,style]) {
  const halfWidth=width/200;
  // BenchKits' slats extend at least 268 mm. Include the tilted iron back
  // and legs when testing a proposed location, even on backless seats.
  return {id,x,z,yaw,halfWidth,halfDepth:.268,radius:Math.hypot(halfWidth,.42),style};
}

export const overlaps=(seat,ring,pad=0)=>ring&&(inside(seat.x,seat.z,ring)||
  ring.some((a,i)=>rackIntersectsSegment(seat,a,ring[(i+1)%ring.length],pad)));

// Keep all four BenchSupport anchors on a standalone path. On a raised
// sidewalk also keep the whole seat slab on its donor, away from drops.
function supported(seat,{apron,path}) {
  const stone=seat.style===2||seat.style===3;
  const width=path?(stone?.69:.615)*seat.halfWidth/.825:seat.halfWidth;
  const depth=path?(stone?.2:seat.style===1?.12:.185):.27;
  const c=Math.cos(seat.yaw),s=Math.sin(seat.yaw);
  for(const u of [-width,width])for(const v of [-depth,depth]){
    if(!inside(seat.x+u*c+v*s,seat.z-u*s+v*c,path||apron))return false;
  }
  return true;
}

export function benchCorridors(roads) {
  const caps=roadBendCaps(roads),cache=new WeakMap();
  const near=spatialIndex(roads.filter(r=>!r.bridge&&!r.tunnel&&r.w>0&&Number(r.layer??r.tags?.layer??0)===0),
    r=>bounds([r.a,r.b]),32);
  function mask(r){
    if(cache.has(r))return cache.get(r);
    const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz);
    const foot=r.walk&&!r.cycle;
    const axis={nx:-dz/len,nz:dx/len,len,r};
    const frame=pavementFrame(reviewedSurface(r));
    const apron=frame?.profile===1&&generatedPavingRing(r,caps);
    const width=foot?Math.min(1.2,r.w):r.w+.04+2.4;
    const zone={...axis,foot,frame,apron,path:foot&&generatedPavingRing(r,caps),
      half:width/2,ring:roadRing(r,width,foot?.06:.1,caps),
      curb:!foot&&roadRing(r,r.w+.04,.1,caps)};
    cache.set(r,zone);
    return zone;
  }
  const offset=(p,{r,nx,nz})=>(p.x-r.a[0])*nx+(p.z-r.a[1])*nz;
  function conflicts(seat) {
    return near(seat.x,seat.z,25).map(mask).filter(zone=>{
      const {foot,r,apron,frame,ring}=zone;
      if(!overlaps(seat,ring))return false;
      if(foot)return (r.highway??r.tags?.highway)!=='pedestrian'&&
        !['private','no'].includes(r.access??r.tags?.access)&&r.tags?.covered!=='yes';
      return apron&&inside(seat.x,seat.z,apron)&&(offset(seat,zone)>0?frame.right:frame.left);
    });
  }
  // Never jump across the path or to the opposite side of a street.
  function move(seat,source,conflict,obstacle) {
    const local=near(seat.x,seat.z,26).map(mask);
    let best,bestDistance=1.25;
    for(const zone of conflict){
      const {r,nx,nz,len,half}=zone;
      const side=offset(seat,zone),along=(seat.x-r.a[0])*nz-(seat.z-r.a[1])*nx;
      if(!side||along<0||along>len)continue;
      const c=Math.cos(seat.yaw),s=Math.sin(seat.yaw);
      const reach=Math.abs(nx*c-nz*s)*seat.halfWidth+Math.abs(nx*s+nz*c)*.335;
      const shift=half+reach+.015-Math.abs(side);
      if(shift<=0||shift>1.26)continue;
      const x=+(seat.x+Math.sign(side)*shift*nx).toFixed(2);
      const z=+(seat.z+Math.sign(side)*shift*nz).toFixed(2);
      const d=Math.hypot(x-seat.x,z-seat.z);
      if(d>bestDistance||Math.hypot(x-source[0],z-source[1])>2.01)continue;
      const p={...seat,x,z,halfDepth:.335};
      if(conflict.some(a=>offset(p,a)*offset(seat,a)<=0||!supported(p,a)))continue;
      if(local.some(a=>overlaps(p,a.foot||a.apron?a.ring:a.curb))||obstacle(p,seat))continue;
      best=p;
      bestDistance=d;
    }
    return best;
  }
  return {conflicts,move};
}
