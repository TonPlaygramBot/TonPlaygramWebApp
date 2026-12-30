import {cellKey} from './spatialKeys.mjs';
import {findMappedBusStop} from './mappedBusDwell.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// Index each marker into the nine possible search cells in source order.
// A search shorter than a cell reaches at most one neighbour per axis.
// One lookup thus preserves the full scan's first legal stop and tie breaks.
const stopCellSize=128;
function stopCells(stops){
  const cells=new Map();
  for(const stop of stops){
    const cx=Math.floor(stop.x/stopCellSize),cz=Math.floor(stop.z/stopCellSize);
    if(!Number.isFinite(cx)||!Number.isFinite(cz))return null;
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      const key=cellKey(cx+dx,cz+dz);
      let bucket=cells.get(key);
      if(!bucket)cells.set(key,bucket=[]);
      bucket.push(stop);
    }
  }
  return cells;
}

// Start part of the existing fleet on legal approaches to mapped city stops.
// Recheck the road, right-hand curb and clearance, including room for the bus
// to come to rest. A changed street or occupied bay simply skips the start.
export function transitStarts(edges,point,stops,free,limit=2){
  const starts=[],used=new Set();
  const cells=stops.length>16&&edges.length>16?stopCells(stops):null;
  for(const edge of edges){
    const start=point(edge,0),end=point(edge,1);
    let candidates=stops;
    if(cells&&edge.len+8<stopCellSize){
      candidates=cells.get(cellKey(Math.floor(start.x/stopCellSize),Math.floor(start.z/stopCellSize)));
      if(!candidates)continue;
    }
    for(const stop of candidates){
      if(used.has(stop.id)||Math.abs(stop.x-start.x)>edge.len+8||Math.abs(stop.z-start.z)>edge.len+8)continue;
      const t=Math.max(10,distance(start,stop)-23)/edge.len;
      if(t>=1)continue;
      const origin=point(edge,t);
      const bus={...origin,heading:Math.atan2(start.x-end.x,start.z-end.z)};
      if(!findMappedBusStop(bus,start,end,edge.w,[stop]))continue;
      const along=(stop.x-start.x)*(end.x-start.x)+(stop.z-start.z)*(end.z-start.z);
      const berth=point(edge,(along/edge.len-7.5)/edge.len);
      if(!free(origin,bus.heading)||!free(berth,bus.heading)||starts.some(s=>distance(s.origin,origin)<38))continue;
      starts.push({origin,edge,stop,berth});
      if(starts.length>=limit)return starts;
      used.add(stop.id);
      break;
    }
  }
  return starts;
}

// Live state belongs to the individual walker, never the pavement marker.
// A brief greeting ends even if traffic blocks a bus or it changes ownership.
const greetings=new WeakMap();
export function placeGreeter(n,bus,paths,clear){
  const stop=bus.stopTarget;
  if(!stop)return false;
  let best;
  for(const path of paths){
    if(!path.walk||path.bridge)continue;
    const dx=path.b[0]-path.a[0],dz=path.b[1]-path.a[1];
    const length=Math.hypot(dx,dz);
    if(length<10)continue;
    const t=((stop.x-path.a[0])*dx+(stop.z-path.a[1])*dz)/length**2;
    if(t<-.4||t>1.4)continue;
    const a={x:path.a[0],z:path.a[1]},b={x:path.b[0],z:path.b[1]};
    for(const side of [-1,1]){
      const f=Math.min(1-1/length,Math.max(1/length,t+side*3.4/length));
      const p={x:a.x+dx*f,z:a.z+dz*f},gap=distance(stop,p);
      if(gap<3||gap>7||best&&gap>=best.gap)continue;
      const end=side>0?b:a;
      if(distance(p,end)<3||!clear(p,end))continue;
      best={p,gap,path:[a,b],pathIndex:side>0?1:0};
    }
  }
  if(!best)return false;
  const {p,path,pathIndex}=best;
  Object.assign(n,p,{heading:Math.atan2(p.x-bus.x,p.z-bus.z),path,pathIndex});
  greetings.set(n,{busId:bus.id,stopId:stop.id,until:19});
  return true;
}

// Later calls use one existing walker near the same curb. Selection runs on
// target acquisition only. Neither the sidewalk route nor position is changed.
export function noticeBusArrival(bus,time,people,onPavement){
  const stop=bus.stopTarget;
  if(!stop)return;
  let closest,range=6.5;
  for(const n of people){
    if(n.kind!=='civilian'||n.motion!=='walk'||n.role||n.health<=0||!n.path?.length||
        n.panicUntil>time||n.behavior==='defend'||greetings.has(n))continue;
    const gap=distance(n,stop);
    const side=(n.x-bus.x)*Math.cos(bus.heading)-(n.z-bus.z)*Math.sin(bus.heading);
    if(gap>=range||side<2.5||!onPavement(n))continue;
    closest=n;range=gap;
  }
  if(closest)greetings.set(closest,{busId:bus.id,stopId:stop.id,until:time+19});
}

export function greetingIntent(n,time,vehicles,visible){
  const wait=greetings.get(n);
  if(!wait)return;
  const bus=vehicles.find(c=>c.id===wait.busId);
  if(!bus||bus.driver||!bus.npcDriver||bus.destroyed||bus.burning||n.panicUntil>time||
      time>wait.until||distance(n,bus)>34||!visible(n,bus)||
      (bus.stopTarget?.id!==wait.stopId&&!(bus.doorsUntil>time))){
    greetings.delete(n);
    return;
  }
  if(bus.doorsUntil>time&&Math.abs(bus.speed)<.01){
    wait.waveAt??=time;
    if(time-wait.waveAt>1.9){
      greetings.delete(n);
      return;
    }
  }
  const x=bus.x-Math.sin(bus.heading)*7.45,z=bus.z-Math.cos(bus.heading)*7.45;
  n.behavior=wait.waveAt===undefined?'await-bus':'greet-bus';
  return {goal:n,speed:0,glance:Math.atan2(n.x-x,n.z-z),anim:'idle'};
}

// Dwell covers the complete mechanism, including closing. A player taking
// over a stationary vehicle must not inherit a permanently open door.
export function busVisit(bus,time){
  if(!bus.npcDriver||bus.driver||bus.destroyed||bus.burning)return 'off';
  if(bus.doorsUntil>time&&Math.abs(bus.speed)<.01){
    const remaining=bus.doorsUntil-time;
    if(remaining<=.8)return 'closing';
    return remaining>4.5?'opening':'open';
  }
  return bus.stopTarget?'approach':'route';
}
