import {edges,fields} from './streetSurfaceEvidence.mjs';

// Only visual consumers use these records. Keep the original road as the
// identity of all bend, spatial, navigation and collision lookups.
const starts=new Map();
for(const edge of edges){
 const x=edge[0];
 if(!starts.has(x))starts.set(x,[]);
 starts.get(x).push(edge);
}
const cache=new WeakMap();
export function reviewedSurface(road){
 const bucket=starts.get(road.a[0]);
 if(!bucket||road.bridge||road.tunnel||road.cycle||Number(road.layer??road.tags?.layer??0)!==0||
    road.tags?.covered==='yes'||['no','private'].includes(road.access??road.tags?.access))return road;
 if(cache.has(road))return cache.get(road);
 for(const [,z,bx,bz,walk,way,profile] of bucket){
  if(z!==road.a[1]||bx!==road.b[0]||bz!==road.b[1]||walk!==Number(!!road.walk)||way!==Number(road.way??0))continue;
  const [expected,delta]=fields[profile];
  let same=true;
  for(const k in expected)if((road.tags?.[k]??road[k]??null)!==expected[k]){same=false;break}
  if(!same)continue;
  const result={...road,tags:{...road.tags,...delta},reviewedSurface:true};
  cache.set(road,result);
  return result;
 }
 return road;
}
