// Compute one distance per start. Preserve the source order of tied roads
// so deterministic population indexes still refer to the same segments.
export function byRoadStart(roads,origin,startOf=road=>road.a){
  return roads.map(road=>{
    const [x,z]=startOf(road);
    return {road,distance:Math.hypot(x-origin.x,z-origin.z)};
  }).sort((a,b)=>a.distance-b.distance).map(entry=>entry.road);
}
