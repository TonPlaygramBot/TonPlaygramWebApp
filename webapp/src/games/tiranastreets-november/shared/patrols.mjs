import {byRoadStart} from './roadOrder.mjs';
import {roadsidePoint,clearRoadSegment} from './streetSafety.mjs';
import {forceWeaponFor} from './uploadedWeapons.mjs';
/** Fixed patrol routes, not officers teleported around the camera. */
export function createFootPatrols(world,spawn,count=32,spread=false,collide) {
  const routes=[];
  const roads=byRoadStart(world.roads.filter(r=>!r.walk&&!r.bridge&&!r.tunnel&&
    Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1])>24),spawn);
  // Reserve a partner pair in each outer sector for local free roam.
  // Sample the already ordered roads once, without adding any patrols.
  const outer=new Map();
  if(spread)for(const road of roads){
    const dx=road.a[0]-spawn.x,dz=road.a[1]-spawn.z;
    const radius=dx*dx+dz*dz;
    if(radius<540**2||radius>1400**2)continue;
    const sector=Math.floor(4*Math.atan2(dz,dx)/Math.PI+8)%8;
    if(!outer.has(sector))outer.set(sector,[]);
    const list=outer.get(sector);
    if(list.length<8)list.push(road);
  }
  const add=r=>{
    const middle={x:(r.a[0]+r.b[0])/2,z:(r.a[1]+r.b[1])/2};
    if(routes.some(path=>Math.hypot(path[0].x-middle.x,path[0].z-middle.z)<90))return false;
    const a=roadsidePoint({x:r.a[0]*.8+r.b[0]*.2,z:r.a[1]*.8+r.b[1]*.2},.45,true);
    const b=roadsidePoint({x:r.a[0]*.2+r.b[0]*.8,z:r.a[1]*.2+r.b[1]*.8},.45,true);
    if(!a||!b||!clearRoadSegment([a.x,a.z],[b.x,b.z],.45))return false;
    // A clear carriageway alone does not exclude riverside railings or seats.
    // Reject the whole route instead of displacing either end of the pair.
    if(collide){
      const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.4));
      for(let i=0;i<=n;i++){
        const t=i/n;
        if(collide({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},.45))return false;
      }
    }
    routes.push([a,b]);
    return true;
  };
  for(const sector of outer.values())if(routes.length<Math.floor(count/4))sector.some(add);
  for(const r of roads){
    if(routes.length>=Math.ceil(count/2))break;
    add(r);
  }
  return routes.flatMap((path,i)=>[0,1].map(seat=>({
    id:`foot-patrol-${i}-${seat}`,kind:'police',role:'street-patrol',forceCharacter:i%4===1?'traffic_officer':'patrol_officer',
    squadId:`foot-patrol-${i}`,motion:'walk',x:path[seat].x,z:path[seat].z,heading:0,speed:0,
    health:100,weapon:forceWeaponFor('patrol_officer',seat),path,pathIndex:1-seat,nextShot:0,downUntil:0,
    patrol:true,anim:'walk'
  }))).slice(0,count);
}
