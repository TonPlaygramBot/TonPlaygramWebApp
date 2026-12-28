import {CROSSING} from './pedestrianCrossingData.mjs';
import {SIGNALS,pedestrianGreen} from './streetLayout.mjs';

const {nodes,alternatives}=CROSSING;
const signal=SIGNALS.find(s=>s.id===CROSSING.signal&&s.version===CROSSING.revision&&s.crossing);
const point=([x,z])=>({x,z});
const routes=alternatives.map(legs=>legs.map(corners=>corners.map(point)));
const same=(p,[x,z])=>p?.x===x&&p.z===z;

// The offline Detour corridors stop at every AI decision. Match both ends
// exactly, so a changed way, another world or a different route falls back.
export function crossingWaypoint(n,goal,time,clear){
  if(!signal||n.motion!=='walk'||n.kind!=='civilian'||n.path.length!==2||
    Math.abs(n.x-signal.x)>20||Math.abs(n.z-signal.z)>12)return goal;
  const start=n.path[1-n.pathIndex];
  const from=nodes.findIndex(p=>same(start,p)),to=nodes.findIndex(p=>same(goal,p));
  if(from<0||to<0||Math.abs(from-to)!==1)return goal;
  if(to===2){
    // Wait on the approach. Once on the road, finish crossing even when
    // the shared clock changes. Moving traffic is still checked every step.
    const side=(n.x-signal.x)*Math.cos(signal.yaw)-(n.z-signal.z)*Math.sin(signal.yaw);
    const outside=Math.abs(side)-signal.width/2;
    if(outside>=0&&outside<1&&!pedestrianGreen(signal,time))return null;
  }
  const leg=Math.min(from,to)*2+Number(from>to);
  let corners=routes[0][leg];
  if(routes[1][leg].length&&!clear(n,goal))corners=routes[1][leg];
  // Take the farthest reachable forward corner. A differently placed car
  // can obstruct either corridor, in which case steerNPC handles the goal.
  for(let i=corners.length-1;i>=0;i--){
    const p=corners[i];
    if((p.x-n.x)*(goal.x-n.x)+(p.z-n.z)*(goal.z-n.z)>0&&clear(n,p))return p;
  }
  // Junctions can be consumed up to 55 cm early. Finish the approach
  // before turning if that shortcut would clip the first obstacle corner.
  if(corners.length){
    const gap=Math.hypot(n.x-start.x,n.z-start.z);
    if(gap>.02&&gap<.6&&clear(n,start))return start;
  }
  return goal;
}
