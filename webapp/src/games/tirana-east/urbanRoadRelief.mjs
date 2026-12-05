import {roadRing,clipRingToBounds} from '../tirana-environment/roadSurfaceCore.mjs';
import {TERRAIN_STEP,TRAVEL_BOUNDS} from './terrainCore.mjs';
import {urbanReliefHeight} from './urbanReliefCandidate.mjs';

const STEP=TERRAIN_STEP;
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const flagged=value=>value!==undefined&&value!==null&&value!==false&&value!==0&&value!=='0'&&value!=='no'&&value!=='';
const within=([x,z])=>x>=TRAVEL_BOUNDS[0]&&z>=TRAVEL_BOUNDS[1]&&x<=TRAVEL_BOUNDS[2]&&z<=TRAVEL_BOUNDS[3];
const area2=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);

export function isRoadReliefCandidate(road){
 // Decks, ramps with known layering and tunnels must await a separate
 // road-elevation model. There is no visual or physics fallback conversion.
 return !!road&&point(road.a)&&point(road.b)&&within(road.a)&&within(road.b)&&Number.isFinite(road.w)&&road.w>0&&road.w<=80&&
  !['bridge','tunnel','layer','covered','ford','walk','cycle'].some(k=>flagged(road[k])||flagged(road.tags?.[k]))&&
  !['private','no'].includes(road.access)&&!['private','no'].includes(road.motorVehicle);
}
function clipDiagonal(ring,limit,sign){
 const result=[];
 for(let i=0;i<ring.length;i++){
  const a=ring[i],b=ring[(i+1)%ring.length],da=sign*(a[0]+a[1]-limit),db=sign*(b[0]+b[1]-limit);
  if(da>=0)result.push(a);
  if((da>=0)!==(db>=0)){
   const t=da/(da-db),x=a[0]+(b[0]-a[0])*t;
   result.push([x,limit-x]);
  }
 }
 return result;
}
/** A render-only preview of a source carriageway on the proposed terrain.
 * Each output triangle lies on exactly one of the terrain's fixed triangles.
 * A caller can stream these into its existing cell batch; no per-road mesh.
 * No game consumers are enabled until terrain, water, decks and collision agree. */
export function* urbanRoadReliefTriangles(road,offset=.09){
 if(!Number.isFinite(offset)||Math.abs(offset)>1)throw new RangeError('Road surface offset outside preview range');
 if(!isRoadReliefCandidate(road))return;
 const ring=roadRing(road);
 if(!ring)return;
 const minX=Math.floor(Math.min(...ring.map(p=>p[0]))/STEP),maxX=Math.floor(Math.max(...ring.map(p=>p[0]))/STEP);
 const minZ=Math.floor(Math.min(...ring.map(p=>p[1]))/STEP),maxZ=Math.floor(Math.max(...ring.map(p=>p[1]))/STEP);
 for(let zi=minZ;zi<=maxZ;zi++)for(let xi=minX;xi<=maxX;xi++){
  const x=xi*STEP,z=zi*STEP,cell=clipRingToBounds(ring,[x,z,x+STEP,z+STEP]);
  if(cell.length<3)continue;
  for(const sign of [-1,1]){
   const side=clipDiagonal(cell,x+z+STEP,sign);
   for(let i=1;i+1<side.length;i++){
    const a=side[0],b=side[i],c=side[i+1],d=area2(a,b,c);
    if(Math.abs(d)<1e-9)continue;
    yield (d>0?[a,c,b]:[a,b,c]).map(([u,v])=>[u,urbanReliefHeight(u,v)+offset,v]);
   }
  }
 }
}
