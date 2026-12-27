import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {trafficDecision, trafficLanePoints, vehicleSeparation, vehicleSize} from '../shared/trafficSimulation.mjs';
import {cornerSpeed, drivingScale} from '../shared/drivingScale.mjs';
import {vehicleOverlapsPolygon} from '../shared/vehicleContacts.mjs';
import {updateTrafficPose} from '../shared/trafficPose.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
const turn=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(x,limit)=>Math.max(-limit,Math.min(x,limit));

export function stopPatrol(u,reason=''){
  u.braking=u.speed>.05;
  u.speed=u.vx=u.vz=u.yawRate=u.steerAngle=u.steering=0;
  u.trafficReason=reason;
}

// The nearest graph vertex can be behind a patrol already partway along a
// long edge. Replanning at speed must not send it back to the same vertex.
function waypoint(u,goal,now,env){
  const range=distance(u,goal),error=turn(heading(u,goal)-u.heading);
  if(range<85&&Math.cos(error)>0&&Math.abs(Math.sin(error)*range)<3.5&&env.clear(u,goal)){
    if(u.path.length)u.path=[];
    u.pathIndex=0;u.nextRoute=0;return goal;
  }
  if(now>=u.nextRoute&&(!u.path[u.pathIndex]||distance(goal,u.routeTarget||u)>13)){
    const path=env.route(env.nearestNode(u.x,u.z),env.nearestNode(goal.x,goal.z));
    u.path=trafficLanePoints(path);
    u.pathIndex=0;u.nextRoute=now+1;u.routeTarget={x:goal.x,z:goal.z};
    const [a,b]=u.path;
    if(b){
      const dx=b.x-a.x,dz=b.z-a.z,x=u.x-a.x,z=u.z-a.z;
      if(x*dx+z*dz>0&&Math.abs(x*dz-z*dx)<4*Math.hypot(dx,dz))u.pathIndex++;
    }
  }
  while(u.path[u.pathIndex]&&distance(u,u.path[u.pathIndex])<Math.max(1.7,u.speed*.22))u.pathIndex++;
  return u.path[u.pathIndex]||(range<45&&env.clear(u,goal)?goal:null);
}

// Full oriented footprint against the Career collision world (including
// local fixtures). Query every grid cell the body can touch at a seam.
function blocked(sim,pose,vehicles,people,env){
  const {width,length}=vehicleSize(pose),r=Math.hypot(width,length)/2;
  if(vehicles.some(c=>c.id!==pose.id&&vehicleSeparation(pose,c)))return true;
  const c=Math.cos(pose.heading),s=Math.sin(pose.heading);
  for(const n of people){
    if(n.motion==='drive'||n.carId||n.aircraftId||n.health<=0)continue;
    const x=n.x-pose.x,z=n.z-pose.z;
    if(Math.abs(x*c-z*s)<width/2+.36&&Math.abs(x*s+z*c)<length/2+.36)return true;
  }
  if(sim.world.legacyBounds&&env.collide({x:pose.x,z:pose.z},width/2,false))return true;
  const y=groundHeight(pose.x,pose.z)+.08,checked=new Set();
  for(const dx of [-r,r])for(const dz of [-r,r]){
    const cell=sim.world.nearby(pose.x+dx,pose.z+dz);
    if(checked.has(cell))continue;
    checked.add(cell);
    for(const b of cell){
      if(b.h<=y||b.minY>y+(pose.h||1.8)||b.minX>pose.x+r||b.maxX<pose.x-r||b.minZ>pose.z+r||b.maxZ<pose.z-r)continue;
      if(vehicleOverlapsPolygon(pose,b))return true;
    }
  }
  return false;
}

export function drivePatrol(sim,u,goal,onFoot,dt,env,grids){
  const now=sim.state.elapsed,range=distance(u,goal);
  const next=waypoint(u,goal,now,env);
  if(!next||range<1){stopPatrol(u);return;}
  const vehicles=grids.vehicles.near(u.x,u.z,65),people=grids.people.near(u.x,u.z,48);
  const desired=heading(u,next),error=turn(desired-u.heading);
  const tune=drivingScale(u),before=u.speed;
  const cruise=Math.min(tune.maximum*.76,u.duty==='search'?15:onFoot?17:24);
  u.cruise=cornerSpeed(error,cruise);
  // Slow before corners, not at every survey point on a straight street.
  const after=u.path[u.pathIndex+1];
  if(after){
    const bend=turn(heading(next,after)-desired);
    const corner=cornerSpeed(bend,cruise);
    u.cruise=Math.min(u.cruise,Math.sqrt(corner**2+14*distance(u,next)));
  }
  const decision=trafficDecision(u,vehicles,people,now,false,true,'solo');
  const stoppingGap=onFoot?11:u.pursuitRole==='pursue'?5.5:2;
  const gap=Math.max(0,range-stoppingGap);
  const leadSpeed=next===goal&&!onFoot&&u.pursuitRole==='pursue'?u.lastSeen.speed||0:0;
  const target=Math.min(decision.target,Math.sqrt(16*gap+leadSpeed**2));
  const speed=Math.max(0,before+Math.max(-tune.braking*dt,Math.min(tune.acceleration*dt,target-before)));
  const travel=Math.max(0,Math.min(gap,decision.gap,speed*dt));
  if(travel<=.0001){stopPatrol(u,decision.reason);return;}
  const pose={...u};
  updateTrafficPose(pose,u.heading+clamp(error,.32),travel,dt);
  const dx=-Math.sin(pose.heading)*travel,dz=-Math.cos(pose.heading)*travel;
  const steps=Math.ceil(travel/.35);
  for(let i=1;i<=steps;i++){
    pose.x=u.x+dx*i/steps;pose.z=u.z+dz*i/steps;
    if(blocked(sim,pose,vehicles,people,env)){
      stopPatrol(u,'obstacle');return;
    }
  }
  Object.assign(u,pose,{speed:travel/dt,vx:dx/dt,vz:dz/dt,braking:travel/dt<before-.001,trafficReason:decision.reason});
}
