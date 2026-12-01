import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {clearStreetPoint} from '../tiranastreets/shared/streetSafety.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {CITY_SOURCE} from '../tirana-city-source/sourceData.mjs';
import {MAPPED_TREES} from '../tirana-city-source/registry.mjs';
import {STREET_LIFE} from '../tirana-street-life/streetLifeData.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {distance} from './placementCore.mjs';

// Two archived Todi pins need bounded same-side verge adjustments because
// their raw source positions intersect the game's carriageway.
const checked=[
 ['node/11787852559','174365988:4',1.8],
 ['node/12103386208','1306937788:2',1.4]
];
const RADIUS=1.15;
const tooClose=(s,{x,z},limit)=>Math.hypot(s.x-x,s.z-z)<limit;

export function todiWasteRestorations(fixtures,blocked=()=>false){
 const added=[];
 for(const [id,host,offset] of checked){
  const node=NEIGHBOURHOOD.places.find(p=>p.id===id), road=WORLD.roads.find(r=>r.id===host);
  if(!node?.point||node.tags?.amenity!=='waste_disposal'||node.tags?.location==='underground'||node.tags?.indoor==='yes'||
    !road||road.name!=='Rruga Todi Shkurti'||road.walk||road.bridge||road.tunnel||
    fixtures.some(p=>p.id===id))continue;
  const [x,z]=node.point,dx=road.b[0]-road.a[0],dz=road.b[1]-road.a[1],length=Math.hypot(dx,dz);
  if(length<1||distance(node.point,road.a,road.b)>3.1)continue;
  const ux=dx/length,uz=dz/length;
  let nx=-uz,nz=ux;
  if((x-road.a[0])*nx+(z-road.a[1])*nz<0){nx=-nx;nz=-nz;}
  const q={x:x+nx*offset,z:z+nz*offset};
  if(!pointInUrbanBounds(q,RADIUS)||!clearStreetPoint(q,RADIUS)||blocked(q.x,q.z,1.2)||
    fixtures.some(p=>tooClose(p,q,1.75))||added.some(p=>tooClose(p,q,2.3))||
    MAPPED_TREES.some(p=>tooClose(p,q,1.6))||STREET_LIFE.stops.some(p=>tooClose(p,q,4))||
    WORLD.roads.some(r=>r.walk&&distance([q.x,q.z],r.a,r.b)<r.w/2+RADIUS)||
    [...STREET_LIFE.storefronts,...NEIGHBOURHOOD.storefronts].some(p=>tooClose(p,q,3.5))||
    CITY_SOURCE.entrances.some(e=>Math.hypot(e.p[0]-q.x,e.p[1]-q.z)<4)||
    NEIGHBOURHOOD.places.some(e=>e.tags?.entrance&&e.point&&Math.hypot(e.point[0]-q.x,e.point[1]-q.z)<4))continue;
  // Reject geometry that would use the only clear strip past the container.
  if(![-.9,-.45,0,.45,.9].every(t=>clearStreetPoint({x:q.x+2.05*nx+t*ux,z:q.z+2.05*nz+t*uz},.63)))continue;
  added.push({...q,id,kind:'waste_container',point:node.point,y:groundHeight(q.x,q.z)+.065,
    yaw:Math.atan2(nx,nz),placement:'mapped waste disposal; safe game verge adjustment'});
 }
 return added;
}
