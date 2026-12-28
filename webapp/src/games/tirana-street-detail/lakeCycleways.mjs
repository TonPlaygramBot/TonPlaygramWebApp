import {LAKE_CYCLE_WAYS} from './lakeCycleData.mjs';
import {inside,bounds,spatialIndex} from '../tirana-city-completion/placementCore.mjs';
import {segmentDistance} from './roadDetailCore.mjs';

// The park loop is a mix of dedicated lanes and shared trails. No cycle
// paint is inferred from pedestrian-only links or a path's name.
export function lakeCycling(roads){
 const archive=id=>id==='1571788787'?'620571650':id;
 const source=new Map(LAKE_CYCLE_WAYS.map(([id])=>[archive(id),[]]));
 for(const r of roads)if(r.cycle)source.get(r.way)?.push(r);
 // This junction was merged under a different ID without moving it.
 const node=(id,n)=>id==='1163866755'&&n==='5863083680'?'4678477850':n;
 const result=[];
 for(const [id,start,end,count] of LAKE_CYCLE_WAYS){
  const rows=source.get(archive(id)),from=rows.findIndex(r=>r.nodeA===start);
  if(from<0)continue;
  const run=rows.slice(from,from+count);
  if(run.length!==count||run.at(-1).nodeB!==end||run.some((r,i)=>
   r.bridge||r.tunnel||r.layer!==0||r.tags.highway!=='cycleway'||(r.tags['cycleway:surface']||r.tags.surface)!=='asphalt'||
   r.tags.bicycle==='no'||['no','private'].includes(r.tags.access)||
   (i&&run[i-1].nodeB!==r.nodeA)||Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1])<.1))continue;
  for(const r of run){
   const width=Number(r.tags['cycleway:width']||r.tags.width);
   const shared=r.tags.segregated!=='yes'&&['yes','designated'].includes(r.tags.foot);
   result.push({a:r.a,b:r.b,way:'way/'+id,archiveWay:r.way,nodes:[node(id,r.nodeA),node(id,r.nodeB)],
    kind:'path',side:0,surface:'asphalt',district:true,park:true,shared,
    oneway:Number(r.tags.oneway==='yes'),width:width||r.w,widthAccuracy:width?'source-tag':'estimated'});
  }
 }
 return result;
}

export function parkWaterMask(world){
 const lakes=(world.waterAreas??[]).filter(a=>a.id==='way/249196321'||a.id==='way/466431832')
  .flatMap(a=>a.polygons);
 const nearby=spatialIndex(lakes,p=>bounds(p.outer));
 return (x,z,pad)=>nearby(x,z,pad).some(({outer,holes})=>inside(x,z,outer,holes)||
  outer.some((a,i)=>segmentDistance(x,z,a,outer[(i+1)%outer.length])<pad));
}
