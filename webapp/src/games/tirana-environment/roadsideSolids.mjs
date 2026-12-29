import {bridgeRailSections} from './infrastructureCore.mjs';
import {ringObstacles} from './ringRoad.mjs';
import {PEDESTRIAN_RAILS} from './pedestrianRailData.mjs';
import {CITY_GROUND_RAILINGS} from '../tiranastreets/shared/landscape.mjs';
import {clearRoadSegment} from '../tiranastreets/shared/streetSafety.mjs';
import {PARK_FITTINGS} from './parkFittings.mjs';
import {MAPPED_PARKS} from './mappedAmenitiesCore.mjs';
import {BUS_STOPS} from '../tirana-street-life/transitData.mjs';

// Keep the ends flat. Inflating endpoints here would close real gaps
// between bridge spans, and radius is already applied by the moving actor.
function section(id,[x,z],[u,v],radius,h,material){
  const length=Math.hypot(u-x,v-z);
  const a=(v-z)*radius/length,b=(x-u)*radius/length;
  return {id,fixture:true,material,h,p:[[x+a,z+b],[u+a,v+b],[u-a,v-b],[x-a,z-b]]};
}
function seat(id,x,z,yaw,half,back,front,height){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const p=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
  return {id:'bench:'+id,fixture:true,material:'wood',h:height,
    p:[p(-half,back),p(half,back),p(half,front),p(-half,front)]};
}
export function* roadsideSolids(roads){
  for(const item of ringObstacles()){
    if(item.a)yield section(item.id,item.a,item.b,item.radius,item.height,item.material);
    else yield section(item.id,[item.x-item.radius,item.z],[item.x+item.radius,item.z],item.radius,item.height,item.material);
  }
  let i=0;
  for(const {a,b,river} of CITY_GROUND_RAILINGS)
    yield section('street-rail:'+i++,a,b,river?.055:.105,river?1.16:.87,'metal');
  for(const [panel,[id,,x,z,u,v,height]] of PEDESTRIAN_RAILS.entries())
    yield {...section('foot-rail:'+id+':'+i++,[x,z],[u,v],.045,height,'metal'),breakaway:'railing',panel};
  // Use the renderer's accepted rail bays, including its road entrance
  // exclusions. Combine adjacent bays only on the same straight edge.
  for(const road of roads){
    if(!road.bridge||road.tunnel)continue;
    let run;
    for(const {a,b} of bridgeRailSections(road,clearRoadSegment)){
      if(run&&run.b[0]===a[0]&&run.b[1]===a[1])run.b=b;
      else{
        if(run)yield section('bridge-rail:'+i++,run.a,run.b,.055,1.36,'metal');
        run={a,b};
      }
    }
    if(run)yield section('bridge-rail:'+i++,run.a,run.b,.055,1.36,'metal');
  }
  const parks=new Set(MAPPED_PARKS.filter(p=>p.category==='park').map(p=>p.id));
  for(const [way,x,z,yaw] of PARK_FITTINGS)if(parks.has('way/'+way))
    yield {...seat(way,x,z,yaw,.89,-.33,.27,1),breakaway:'bench'};
  for(const stop of BUS_STOPS)if(stop.bench)
    yield seat(stop.id,stop.x,stop.z,stop.yaw,.85,-1.09,-.65,.56);
}
