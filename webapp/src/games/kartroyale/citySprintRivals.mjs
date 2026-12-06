// Input-only rivals for the local Ali Demi → Astir event. No positions, stats,
// gates, velocity or boosts are assigned here; all karts use the same world.
const profile=(name,style,route,lane)=>Object.freeze({name,style,route,lane});
export const CITY_SPRINT_RIVAL_PROFILES=Object.freeze([
 profile('Arben','straight-pass','direct',1),
 profile('Era','inside-line','alternate',-1),
 profile('Luan','late-braker','direct',-1),
 profile('Ina','inside-line','direct',1),
 profile('Besnik','straight-pass','alternate',-1),
]);
export function citySprintRivalProfile(slot){
 if(!Number.isInteger(slot)||slot<1||slot>CITY_SPRINT_RIVAL_PROFILES.length)throw Error('Invalid city rival slot');
 return CITY_SPRINT_RIVAL_PROFILES[slot-1];
}
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=(r)=>Math.atan2(Math.sin(r),Math.cos(r));
const meters=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const NEUTRAL=Object.freeze({steer:0,throttle:false,brake:false,reverse:false,boost:false,drift:false});

function laneGeometry(course){
 let length=0,last=null;
 const edges=course?.path?.map(({a,b,width})=>{
  if(![...(a??[]),...(b??[]),width].every(Number.isFinite)||a?.length!==2||b?.length!==2||width<6||
     last&&(last[0]!==a[0]||last[1]!==a[1]))throw Error('Invalid city rival route');
  const dx=b[0]-a[0],dz=b[1]-a[1],span=Math.hypot(dx,dz);
  if(span<=.001)throw Error('Invalid city rival edge');
  const seg={x:a[0],z:a[1],dx,dz,width,start:length,span,yaw:Math.atan2(dx,dz)};
  length+=span;last=b;return seg;
 });
 if(!edges?.length)throw Error('Missing city rival route');
 function at(m){
  const end=clamp(m,0,length);
  let lo=0,hi=edges.length;
  while(lo+1<hi){
   const i=(lo+hi)>>1;
   if(edges[i].start<=end)lo=i;else hi=i;
  }
  return lo;
 }
 function sample(m){
  const i=at(m),e=edges[i],t=clamp((m-e.start)/e.span,0,1);
  return {x:e.x+e.dx*t,z:e.z+e.dz*t,yaw:e.yaw,width:e.width};
 }
 function project(r,m,dt){
  const min=Math.max(0,m-12),max=Math.min(length,m+5+Math.abs(r.speed)*dt*3);
  let best=Infinity,selected=m;
  for(let i=at(min),end=at(max);i<=end;i++){
   const e=edges[i],t=clamp(((r.x-e.x)*e.dx+(r.z-e.z)*e.dz)/(e.span*e.span),
    clamp((min-e.start)/e.span,0,1),clamp((max-e.start)/e.span,0,1));
   const x=e.x+e.dx*t,z=e.z+e.dz*t,d=(x-r.x)**2+(z-r.z)**2;
   if(d<best){best=d;selected=e.start+e.span*t;}
  }
  return selected;
 }
 return {length,edges,at,sample,project};
}

function traffic(r,peers,line,desired,lateral){
 const sx=Math.sin(line.yaw),sz=Math.cos(line.yaw);
 let limit=Infinity,target=lateral;
 for(const p of peers){
  if(!p||p===r||p.id===r.id||p.finished||p.retired||![p.x,p.z,p.speed].every(Number.isFinite))continue;
  const dx=p.x-r.x,dz=p.z-r.z,front=dx*sx+dz*sz;
  if(front<=1||front>17)continue;
  const side=(p.x-line.x)*sz-(p.z-line.z)*sx;
  if(Math.abs(side)>line.width*.49)continue;
  if(desired!==null&&front>6.5&&r.speed>=p.speed-2&&Math.abs(side-lateral)<2){
   const l=lateral+desired*2.4;
   if(Math.abs(l)<line.width*.39)target=l;
  }
  if(Math.abs(side-target)<1.95||front<6.5&&Math.abs(side-((r.x-line.x)*sz-(r.z-line.z)*sx))<1.95)
   limit=Math.min(limit,Math.max(2,p.speed+(front-3.1)*1.2));
 }
 return {target,limit};
}

export function createCitySprintRivalPolicy(course,slot){
 const identity=citySprintRivalProfile(slot);
 let road=laneGeometry(course),route=identity.route;
 let progress=0,lane=0,offTime=0,reverseUntil=0,lastTime=0,mistakeTurn=-1,mistakeUntil=0,retryGate=null;
 return {
  profile:identity,
  get route(){return route;},
  adoptCourse(course,actualRoute,r,gate){
   if(actualRoute===route)return;
   road=laneGeometry(course);route=actualRoute;
   // The branches share their prefix: a legitimate fork commit is near the
   // previous projection. Re-anchor there without moving the actual kart.
   const anchor=clamp(progress,0,road.length);
   let closest=Infinity;
   for(let m=Math.max(0,anchor-36);m<=Math.min(road.length,anchor+36,gate?.distance??Infinity);m+=1){
    const d=meters(road.sample(m),r);
    if(d<closest){closest=d;progress=m;}
   }
   lane=0;offTime=0;reverseUntil=0;mistakeTurn=-1;mistakeUntil=0;retryGate=null;
  },
  get progress(){return progress;},
  next(r,time,peers=[],dt=1/60,gate){
   if(!r||r.finished||r.retired||![r.x,r.z,r.yaw,r.speed,time].every(Number.isFinite))return {...NEUTRAL};
   const step=clamp(Number.isFinite(dt)?dt:1/60,0,.05);
   progress=road.project(r,progress,step);
   const current=road.sample(progress),look=clamp(4.5+r.speed*.26,4,15);
   const ahead=road.sample(progress+look);
   const gateValid=gate&&[gate.x,gate.z,gate.dx,gate.dz,gate.distance,gate.halfWidth].every(Number.isFinite);
   const gateAhead=gateValid?gate.distance-progress:Infinity;
   const gatePlane=gateValid?(r.x-gate.x)*gate.dx+(r.z-gate.z)*gate.dz:-Infinity;
   const approaching=gateValid&&gateAhead<Math.max(14,r.speed*.55)&&gateAhead>=-9;
   // Pull down to mid-lane before crossing a physical checkpoint. If one was
   // missed at an offset, approach it again from its own local mapped route.
   if(retryGate!==gate||gatePlane<-9)retryGate=null;
   if(gateValid&&gateAhead<-5&&gatePlane>1)retryGate=gate;
   if(retryGate){
    const behind=road.sample(gate.distance-12);
    const err=angle(Math.atan2(behind.x-r.x,behind.z-r.z)-r.yaw);
    if(Math.abs(err)>Math.PI*.58){
     return {...NEUTRAL,steer:clamp(angle(err+Math.PI)*2.5,-1,1),reverse:r.speed<2,brake:r.speed>=2};
    }
    return {...NEUTRAL,steer:clamp(-err*2.95,-1,1),throttle:r.speed<6,brake:r.speed>7};
   }
   const at=road.at(progress);
   let limit=Infinity,corner=0,cornerIndex=-1,cornerDistance=Infinity,cornerSpeed=Infinity;
   const horizon=Math.max(35,r.speed*r.speed/28+14);
   for(let i=at+1;i<road.edges.length;i++){
    const edge=road.edges[i],metres=edge.start-progress;
    if(metres>horizon)break;
    const turn=angle(edge.yaw-road.edges[i-1].yaw);
    if(Math.abs(turn)<.10)continue;
    const minimum=Math.min(edge.width,road.edges[i-1].width);
    const v=clamp(Math.sqrt(Math.max(1,minimum*.63)*10/Math.abs(turn)),5.5,27);
    const stop=Math.sqrt(v*v+2*10*Math.max(0,metres-clamp(r.speed*.22,2,7)));
    limit=Math.min(limit,stop);
    if(cornerIndex<0){corner=turn;cornerIndex=i;cornerDistance=metres;cornerSpeed=v;}
   }
   // Slower apex style approaches closer to the inner line; a runner passes
   // only with room and an upcoming straight. Braking uses normal pedals.
   const straight=Math.abs(corner)<.12||cornerDistance>r.speed*1.5+12;
   let desired=identity.lane*.68;
   if(identity.style==='inside-line'&&cornerDistance<Math.max(11,r.speed*.65)&&Math.abs(corner)>.24)
    desired=Math.sign(corner)*Math.min(1.7,current.width*.19);
   const passing=traffic(r,peers,current,identity.style==='straight-pass'&&straight&&!approaching?identity.lane:null,approaching?0:desired);
   lane+=(passing.target-lane)*(1-Math.exp(-step*6));
   const mustCentre=approaching&&gatePlane<-.55&&gateAhead<Math.max(12,r.speed*.45)&&(gate.halfWidth<3.5||gate.distance>road.length-325);
   const targetX=mustCentre?gate.x+gate.dx*1.6:ahead.x+Math.cos(ahead.yaw)*lane;
   const targetZ=mustCentre?gate.z+gate.dz*1.6:ahead.z-Math.sin(ahead.yaw)*lane;
   const turn=angle(Math.atan2(targetX-r.x,targetZ-r.z)-r.yaw);
   const offset=meters(current,r);
   if(r.speed<2.1&&offset>current.width*.22)offTime+=step;else offTime=0;
   if(time<lastTime){offTime=0;reverseUntil=0;mistakeTurn=-1;mistakeUntil=0;}
   lastTime=time;
   if(offTime>.55&&time>=reverseUntil&&Math.abs(turn)>1.05){reverseUntil=time+.64;offTime=0;}
   if(time<reverseUntil)return {...NEUTRAL,steer:clamp(turn*1.3,-1,1),reverse:true};
   if(identity.style==='late-braker'&&Math.abs(corner)>.52&&cornerIndex!==mistakeTurn&&cornerDistance>2&&
      cornerDistance<13&&r.speed>cornerSpeed*1.27&&cornerIndex%3!==0){
    mistakeTurn=cornerIndex;mistakeUntil=time+.25;
   }
   const late=time<mistakeUntil&&cornerDistance>3&&offset<current.width*.23&&Math.abs(turn)<.70;
   // The short missed braking window is observable; bump/clearance panic and
   // traffic checks still apply so it cannot become an advantage at a contact.
   if(late)limit*=1.22;
   limit=Math.min(limit,passing.limit);
   if(mustCentre)limit=Math.min(limit,17);
   if(Math.abs(turn)>.80)limit=Math.min(limit,7.5);
   else if(Math.abs(turn)>.45)limit=Math.min(limit,14);
   if(offset>current.width*.45)limit=Math.min(limit,7.5);
   const brake=r.speed>limit+.8,throttle=!brake&&r.speed<limit-.40;
   const boost=identity.style==='straight-pass'&&throttle&&straight&&!approaching&&Math.abs(turn)<.09&&
    r.speed>14&&r.boost>37&&passing.limit===Infinity&&offset<current.width*.27;
   return {steer:clamp(-turn*2.95,-1,1),throttle,brake,boost,drift:false,reverse:false};
  }
 };
}
