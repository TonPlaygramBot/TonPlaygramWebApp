// A local, point-to-point arcade event over the two already mapped city routes.
// Route choice is earned by physically crossing the relevant arm of the junction.
import {createRacer,stepRacer,STEP} from './legacySimulation.mjs';
import {createOpenSprintSampler} from './openSprintDrive.mjs';
import {stepOpenSprint,startOpenSprint} from './openCitySprint.mjs';

export const CITY_BRANCH_IDS=Object.freeze(['direct','alternate']);
const labels={direct:'Via Dritan Hoxha',alternate:'Via Rruga e Kavajës'};
const totalLength=edges=>edges.reduce((sum,edge)=>sum+edge.length,0);
const samePoint=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const sameEdge=(a,b)=>samePoint(a.a,b.a)&&samePoint(a.b,b.b);
// The existing river collider is wider than the deck at this exact mapped
// Brryli exit. Extend the collision-only deck along its two connected approach
// edges, never across the river generally or into other game modes.
export function cityBranchCollisionRoads(plan,roads){
 const ids=['227935849:0','459205882:0','459205882:1'];
 const mapped=ids.map(id=>roads.find(road=>road.id===id));
 const i=plan.courses.direct.path.findIndex(edge=>edge.sourceId===ids[0]);
 const shared=plan.courses.direct.path.slice(i,i+ids.length);
 if(i<0||!mapped[0]?.bridge||shared.length!==ids.length||
   !mapped.every((road,j)=>road&&road.name==='Ura te Brryli'&&
    shared[j].sourceId===ids[j]&&sameEdge(road,shared[j])&&
    (!j||samePoint(mapped[j-1].b,road.a))))return roads;
 const approaches=new Set(mapped.slice(1));
 return roads.map(road=>approaches.has(road)?{...road,bridge:true}:road);
}
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const gateAt=(sample,distance,route=null)=>{
 const p=sample(distance);
 return Object.freeze({x:p.x,z:p.z,dx:Math.sin(p.yaw),dz:Math.cos(p.yaw),halfWidth:p.width/2-.5,distance,route});
};
function distanceFromRoad(x,z,path){
 let distance=Infinity;
 for(const {a,b,length} of path){
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(length*length),0,1);
  distance=Math.min(distance,Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t));
 }
 return distance;
}
function afterFork(sampler,forkAt,endAt,otherRoad){
 for(let d=18;d<=84&&forkAt+d<endAt-8;d+=2){
  const point=sampler.sample(forkAt+d);
  // A cross-section must be clearly distinct from the other road before
  // crediting the choice, including at short curb-width separations.
  if(distanceFromRoad(point.x,point.z,otherRoad)<point.width+2)continue;
  const before=sampler.sample(forkAt+d-2.5),after=sampler.sample(forkAt+d+2.5);
  if(Math.abs(Math.sin(before.yaw-after.yaw))>.35)continue;
  return forkAt+d;
 }return null;
}
function phaseGates(sample,first,last,route){
 const out=[];
 for(let d=first+175;d<last-30;d+=175)out.push(gateAt(sample,d,route));
 out.push(gateAt(sample,last,route));
 return out;
}
function gridPose(sampler,slot){
 // Turi lines up in the middle row; the same six grid boxes are used in
 // every race. No kart is placed behind the mapped start or outside the lane.
 const index=[2,0,1,3,4,5][slot]??2;
 const p=sampler.sample(3+Math.floor(index/2)*4.4),side=(index%2?1:-1)*Math.min(1.36,p.width/2-.8);
 return {x:p.x+Math.cos(p.yaw)*side,z:p.z-Math.sin(p.yaw)*side,yaw:p.yaw};
}
export function planCityBranchSprint(routes){
 try{
  const {direct,alternate}=routes??{};
  const a=direct?.path,b=alternate?.path;
  if(!a?.length||!b?.length||!samePoint(a[0].a,b[0].a)||!samePoint(a.at(-1).b,b.at(-1).b))return null;
  const samplers={direct:createOpenSprintSampler(direct),alternate:createOpenSprintSampler(alternate)};
  let common=0,tail=0;
  while(common<Math.min(a.length,b.length)&&sameEdge(a[common],b[common]))common++;
  while(tail<Math.min(a.length,b.length)-common&&sameEdge(a.at(-1-tail),b.at(-1-tail)))tail++;
  if(!common||!tail||common+tail>=Math.min(a.length,b.length))return null;
  const forkAt=totalLength(a.slice(0,common)),tailLength=totalLength(a.slice(-tail));
  if(forkAt<35||tailLength<12)return null;
  const commonGates=phaseGates(samplers.direct.sample,0,forkAt-6,null);
  const variant={};
  for(const id of CITY_BRANCH_IDS){
   const other=id==='direct'?'alternate':'direct',own=samplers[id].sample;
   const endAt=samplers[id].length-tailLength;
   const select=afterFork(samplers[id],forkAt,endAt,routes[other].path.slice(common,-tail));
   if(select===null)return null;
   const choice=gateAt(own,select,id),rejoined=endAt+Math.min(30,tailLength/3);
   variant[id]={choice,gates:Object.freeze([choice,...phaseGates(own,select,rejoined,id),...phaseGates(own,rejoined,samplers[id].length,id)]),endAt};
  }
  const fork=samplers.direct.sample(forkAt);
  return Object.freeze({courses:routes,samplers,fork:Object.freeze({x:fork.x,z:fork.z,distance:forkAt}),
   commonGates:Object.freeze(commonGates),variant,targets:Object.freeze(CITY_BRANCH_IDS.map(id=>variant[id].choice)),tailLength});
 }catch{return null;}
}
export const cityBranchRouteLabel=id=>labels[id]??'Choose your route';
export function initialCityBranchTiming(){return {...startOpenSprint(),route:null,progress:0};}
export function cityBranchUpcoming(plan,timing){
 if(timing.finished)return [];
 if(timing.nextGate<plan.commonGates.length)return [plan.commonGates[timing.nextGate]];
 if(timing.route)return [plan.variant[timing.route]?.gates[timing.nextGate-plan.commonGates.length]].filter(Boolean);
 return plan.targets;
}
export function cityBranchGateCount(plan,route){
 return plan.commonGates.length+(route?plan.variant[route].gates.length:Math.max(...CITY_BRANCH_IDS.map(id=>plan.variant[id].gates.length)));
}
function normalizedProgress(plan,route,distance){
 const maxLength=Math.max(plan.samplers.direct.length,plan.samplers.alternate.length);
 if(!route||distance<=plan.fork.distance)return distance/maxLength;
 const {endAt}=plan.variant[route];
 return (distance<=endAt
  ?plan.fork.distance+(distance-plan.fork.distance)/(endAt-plan.fork.distance)*(maxLength-plan.tailLength-plan.fork.distance)
  :maxLength-(plan.samplers[route].length-distance))/maxLength;
}
function captureRoadSegments(course){
 let at=0;
 return course.path.map(edge=>{const distance=at;at+=edge.length;return {...edge,distance};});
}
function liveProgress(plan,roads,racer,state){
 const route=state.route??'direct';
 const lower=state.nextGate
  ?(state.nextGate<=plan.commonGates.length?plan.commonGates[state.nextGate-1]:plan.variant[route].gates[state.nextGate-plan.commonGates.length-1]).distance:0;
 const upper=state.route?cityBranchUpcoming(plan,state)[0]?.distance??lower
  :cityBranchUpcoming(plan,state).length>1?plan.fork.distance:cityBranchUpcoming(plan,state)[0]?.distance??lower;
 const spans=roads[route];
 let lo=0,hi=spans.length;
 while(lo+1<hi){const mid=(lo+hi)>>1;if(spans[mid].distance<=lower)lo=mid;else hi=mid;}
 let best=Infinity,metres=lower;
 for(let i=lo;i<spans.length&&spans[i].distance<=upper;i++){
  const {a,b,width,length,distance}=spans[i],ux=(b[0]-a[0])/length,uz=(b[1]-a[1])/length;
  const d=clamp((racer.x-a[0])*ux+(racer.z-a[1])*uz,Math.max(0,lower-distance),Math.min(length,upper-distance));
  const sideways=Math.hypot(racer.x-a[0]-ux*d,racer.z-a[1]-uz*d);
  if(sideways>width/2+1.5||sideways>=best)continue;
  best=sideways;metres=distance+d;
 }
 return normalizedProgress(plan,state.route,metres);
}
export function stepCityBranchTiming(plan,state,before,after,clock){
 const targets=cityBranchUpcoming(plan,state);
 for(const gate of targets){
  const tick=stepOpenSprint(startOpenSprint(),[gate],before,after,clock);
  if(!tick.finished)continue;
  const route=state.route??gate.route,nextGate=state.nextGate+1;
  const finished=!!route&&nextGate===cityBranchGateCount(plan,route);
  return {route,nextGate,finished,finishTime:finished?tick.finishTime:null,progress:finished?1:normalizedProgress(plan,route,gate.distance)};
 }
 return state;
}
export function createCityBranchDriver(plan,drivingWorld,{id='local',name='Player',slot=0,terrainMode}={}){
 if(!plan||typeof drivingWorld?.move!=='function'||typeof drivingWorld?.recover!=='function')throw Error('Branch race requires mapped roads and city collisions');
 const course=plan.courses.direct,start=gridPose(plan.samplers.direct,slot);
 const track={topology:'open',terrainMode,width:course.minWidth,length:plan.samplers.direct.length,
  points:[...course.path.map(e=>({x:e.a[0],z:e.a[1],width:e.width})),
   {x:course.path.at(-1).b[0],z:course.path.at(-1).b[1],width:course.path.at(-1).width}]};
 const racer=createRacer(track,id,name,slot,false,start);
 racer.roamRecovery={...start};
 const roads={direct:captureRoadSegments(plan.courses.direct),alternate:captureRoadSegments(plan.courses.alternate)};
 let state={...initialCityBranchTiming()},time=0;
 state.progress=liveProgress(plan,roads,racer,state);
 return {
  racer,
  sampler:plan.samplers.direct,
  samplerFor:route=>plan.samplers[route]??plan.samplers.direct,
  get timing(){return {...state};},
  get gates(){return cityBranchUpcoming(plan,state);},
  get total(){return cityBranchGateCount(plan,state.route);},
  step(input,dt=STEP){
   if(state.finished||racer.retired||racer.disconnected||!Number.isFinite(dt)||dt<=0)return {...state};
   const step=Math.min(dt,STEP*3);time+=step;
   const before={x:racer.x,z:racer.z},recoveryAt=racer.recoveryAt,recovering=(racer.waterRecovery||0)>0;
   // Preserve AI metadata for presentation, not the closed-loop AI pace boost.
   const ai=racer.ai;racer.ai=false;
   try{stepRacer(racer,input,track,step,time,'pro',drivingWorld,true);}finally{racer.ai=ai;}
   const next=stepCityBranchTiming(plan,state,before,racer,{
    elapsed:time,recovered:recovering||(racer.waterRecovery||0)>0||racer.recoveryAt!==recoveryAt||!!racer.retired
   });
   if(next!==state){
    const crossed=cityBranchUpcoming(plan,state).find(gate=>!gate.route||gate.route===next.route);
    if(crossed)racer.roamRecovery={x:crossed.x,z:crossed.z,yaw:Math.atan2(crossed.dx,crossed.dz)};
   }
   state=next.finished?next:{...next,progress:liveProgress(plan,roads,racer,next)};racer.nextGate=state.nextGate;racer.gates=state.nextGate;racer.progress=state.progress;
   if(state.finished){racer.finished=true;racer.finishTime=state.finishTime;racer.speed=0;}
   return {...state};
  }
 };
}
