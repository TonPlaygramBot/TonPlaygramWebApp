import type {Point} from './mapCore.mjs';

// Keep the route above the street geometry on both imagery and relief, but
// below gameplay markers. Never extend the road to a shop across a building.
export function MapRoute({route,scale,destination}:{
  route:Point[];scale:number;destination?:Point|null
}){
  const end=route.at(-1);
  if(!end)return null;
  const line=route.length>1?route.map(p=>p.x+','+p.z).join(' '):'';
  const separate=destination&&Math.hypot(end.x-destination.x,end.z-destination.z)>Math.max(6,18*scale);
  return <g fill="none" strokeLinejoin="round" strokeLinecap="round" pointerEvents="none">
    {line&&<>
      <polyline points={line} stroke="#102c30" strokeOpacity=".94" strokeWidth={6*scale}/>
      <polyline points={line} stroke="#d8fa69" strokeWidth={3*scale}/>
    </>}
    {separate&&<circle cx={end.x} cy={end.z} r={5*scale} stroke="#d8fa69" strokeWidth={2*scale}
      fill="#102c30" aria-label="End of mapped route"/>}
  </g>;
}
