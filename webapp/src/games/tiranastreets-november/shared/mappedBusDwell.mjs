// Stop data describes the pavement marker and its road-facing outward normal.
// Keep buses on their current legal lane: no curb snap, turn or route mutation.
const leg=(start,end)=>{
  const length=Math.hypot(end.x-start.x,end.z-start.z);
  return length>.01?{length,fx:(end.x-start.x)/length,fz:(end.z-start.z)/length}:null;
};
const position=(p,start,{fx,fz})=>{
  const dx=p.x-start.x,dz=p.z-start.z;
  return {along:dx*fx+dz*fz,side:-dx*fz+dz*fx};
};
const berthing=(stop,start,edge,laneWidth)=>{
  if(!Number.isFinite(stop.yaw))return null;
  const marker=position(stop,start,edge);
  const pt={along:marker.along-7.5,side:marker.side};
  // This pair of limits rejects the opposing curb, side streets and sites
  // beyond the current segment. Keep junctions clear of the 18 m bus body.
  if(pt.along<3||pt.along>edge.length-8.5||pt.side<1.15||
      pt.side>Math.min(7.5,laneWidth*.55+1.5))return null;
  const facingRoad=Math.sin(stop.yaw)*edge.fz-Math.cos(stop.yaw)*edge.fx;
  return facingRoad>=.65?pt:null;
};
export function findMappedBusStop(bus,start,end,laneWidth,stops) {
  const edge=leg(start,end);
  if(!edge)return null;
  const here=position(bus,start,edge).along;
  if(-Math.sin(bus.heading)*edge.fx-Math.cos(bus.heading)*edge.fz<.78)return null;
  let closest=null,closestAhead=23;
  for(const stop of stops){
    const pt=berthing(stop,start,edge,laneWidth);
    const ahead=pt?pt.along-here:Infinity;
    if(ahead>=2.5&&ahead<closestAhead){closest=stop;closestAhead=ahead;}
  }
  return closest;
}

export function mappedBusDwell(bus,start,end,laneWidth,stops,time) {
  if(time<(bus.doorsUntil||0))return 0;
  bus.doorsUntil=0;
  if(bus.berthedAt)bus.berthedAt=null;
  if(!bus.stopTarget&&time>=bus.busStopAt)
    bus.stopTarget=findMappedBusStop(bus,start,end,laneWidth,stops);
  if(!bus.stopTarget)return Infinity;
  const edge=leg(start,end), pt=edge&&berthing(bus.stopTarget,start,edge,laneWidth);
  const ahead=pt?pt.along-position(bus,start,edge).along:Infinity;
  if(!pt||ahead<-.65){
    bus.stopTarget=null;bus.busStopAt=time+8;
    return Infinity;
  }
  if(ahead<=1.1&&Math.abs(bus.speed)<.01){
    bus.berthedAt=bus.stopTarget.name||null;
    bus.doorsUntil=time+5;
    bus.busStopAt=bus.doorsUntil+40;
    bus.stopTarget=null;
    return 0;
  }
  // Combined with existing trafficDecision and junction caps; this can only
  // reduce the chosen speed. Never open while still rolling.
  return Math.sqrt(Math.max(0,ahead-.8)*3);
}
