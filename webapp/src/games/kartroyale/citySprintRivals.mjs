// Input-only rivals for the local Ali Demi → Astir event. No positions, stats,
// gates, velocity or boosts are assigned here; all karts use the same world.
import {KART_WIDTH} from './racingDimensions.mjs';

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

const activePeer=(r,p)=>p&&p!==r&&(p.id===undefined||p.id!==r.id)&&!p.finished&&!p.retired&&!p.disconnected&&
 Number.isFinite(p.x)&&Number.isFinite(p.z)&&Number.isFinite(p.speed);

// Compare every candidate against the same snapshot before picking a side.
// Reuse the projection records across frames. The maximum pack is six karts.
function traffic(r,peers,line,lateral,preferred,availableWidth,state,time){
 const sx=Math.sin(line.yaw),sz=Math.cos(line.yaw);
 const mine=(r.x-line.x)*sz-(r.z-line.z)*sx;
 let count=0,hold=false,blocked=false;
 for(const p of peers){
  if(!activePeer(r,p))continue;
  const front=(p.x-r.x)*sx+(p.z-r.z)*sz;
  if(front< -20||front>32)continue;
  const side=(p.x-line.x)*sz-(p.z-line.z)*sx;
  const direction=(p.velocityYaw??p.yaw??line.yaw)-line.yaw;
  const speed=p.speed*Math.cos(direction);
  const clearance=((r.bodyWidth||KART_WIDTH)+(p.bodyWidth||KART_WIDTH))*.5+.32;
  const car=state.near[count++]??={};
  car.side=side;car.front=front;car.speed=speed;car.parked=Math.abs(p.speed)<1;car.clearance=clearance;
  car.nextSide=side+Math.sin(direction)*p.speed*.55;
  car.nextFront=front+(speed-r.speed)*.55;
  // At a standstill steering cannot move us onto the intended line. Match
  // the braking check below, including traffic in our actual grid lane.
  const onLine=Math.abs(side-lateral)<clearance;
  if((onLine||Math.abs(side-mine)<clearance)&&front>1&&front<4.6&&car.parked&&Math.abs(r.speed)<1)blocked=true;
  if(onLine&&preferred&&front>5&&front<=18&&r.speed>=speed-.5)hold=true;
  if(state.pass&&(onLine||car.parked)&&front>=-4&&front<=15)hold=true;
 }
 if(!blocked)state.wait=null;
 else if(state.wait===null)state.wait=time;
 const stalled=preferred&&blocked&&time-state.wait>.6;
 if(stalled)hold=true;
 // A kart behind us can be alongside before a lane change is complete.
 // Reserve extra room for steering variation on narrow streets.
 const free=side=>{
  for(let i=0;i<count;i++){
   const c=state.near[i];
   if(Math.max(c.front,c.nextFront)<-4||Math.min(c.front,c.nextFront)>19)continue;
   const margin=c.clearance+.12;
   if(side>Math.min(c.side,c.nextSide)-margin&&side<Math.max(c.side,c.nextSide)+margin)return false;
  }
  return true;
 };
 const room=Math.min(3.05,availableWidth*.5-(r.bodyWidth||KART_WIDTH)*.5-.45);
 const preferredSide=preferred*room;
 if(!hold)state.pass=0;
 if(state.pass){
  // Stay alongside until the rear bumper clears, then ease back to the line.
  state.pass=clamp(state.pass,-room,room);
  if(!free(state.pass))state.pass=0;
 }else if(preferred&&hold){
  if(free(preferredSide))state.pass=preferredSide;
  else if(free(-preferredSide))state.pass=-preferredSide;
 }
 const target=state.pass||lateral;
 let limit=Infinity;
 for(let i=0;i<count;i++){
  const c=state.near[i];
  // Keep the pull-around slow through the turn until clear of the parked kart.
  if(state.pass&&c.parked&&c.front>=-2&&c.front<8)limit=Math.min(limit,3*room);
  if(c.front<=1)continue;
  const ahead=Math.abs(c.side-mine)<c.clearance;
  const onLine=Math.abs(c.side-target)<c.clearance;
  // A stopped kart can still overlap our current lane while the steered
  // path clears it. Test perpendicular distance on the passing side before
  // allowing a slow roll. Otherwise keep the usual stopping distance.
  if(!onLine&&!ahead)continue;
  if(state.pass&&!onLine&&c.parked&&c.front<8){
   const heading=(r.velocityYaw??r.yaw)-line.yaw;
   const separation=((mine-c.side)*Math.cos(heading)+c.front*Math.sin(heading))*Math.sign(target-c.side);
   if(separation>c.clearance+.12)continue;
  }
  const speed=Math.max(0,c.speed),gap=Math.max(0,c.front-3.1);
  const stopping=Math.sqrt(speed*speed+2*22*gap);
  if(stopping<r.speed+2||c.front<8||onLine&&c.front<17)
   limit=Math.min(limit,stopping,onLine?speed+gap*.8:Infinity);
 }
 return {target,limit,backUp:stalled&&state.pass!==0};
}

// Back out through normal inputs. Holding brake while stationary would
// itself engage reverse, so release both pedals when the path is occupied.
function backOut(r,peers,steer){
 const sx=Math.sin(r.yaw),sz=Math.cos(r.yaw);
 for(const p of peers){
  if(!activePeer(r,p))continue;
  const x=p.x-r.x,z=p.z-r.z,behind=-x*sx-z*sz;
  if(behind<=0||Math.abs(x*sz-z*sx)>2.4)continue;
  const closing=p.speed*Math.cos((p.velocityYaw??p.yaw??r.yaw)-r.yaw)-r.speed;
  if(behind<4.5+Math.max(0,closing)*.35)return {...NEUTRAL,brake:Math.abs(r.speed)>.4};
 }
 return {...NEUTRAL,steer:clamp(steer,-1,1),reverse:r.speed<2,brake:r.speed>=2};
}

export function createCitySprintRivalPolicy(course,slot){
 const identity=citySprintRivalProfile(slot),passState={near:[],pass:0,wait:null};
 let road=laneGeometry(course),route=identity.route,stuck=null,previousGate=null,checkpoint=0;
 let progress=0,lane=0,offTime=0,returnUntil=0,reverseUntil=0,lastTime=0,mistakeTurn=-1,mistakeUntil=0,retryGate=null;
 const clearManoeuvre=()=>{
  lane=0;passState.pass=0;passState.wait=null;offTime=0;returnUntil=0;reverseUntil=0;
  mistakeTurn=-1;mistakeUntil=0;retryGate=null;stuck=null;
 };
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
   clearManoeuvre();
  },
  get progress(){return progress;},
  next(r,time,peers=[],dt=1/60,gate){
   if(!r||r.finished||r.retired||r.disconnected||![r.x,r.z,r.yaw,r.speed,time].every(Number.isFinite))return {...NEUTRAL};
   const step=clamp(Number.isFinite(dt)?dt:1/60,0,.05);
   if(time<lastTime){
    clearManoeuvre();previousGate=null;progress=checkpoint=0;
   }
   if(previousGate&&gate!==previousGate&&gate?.distance>previousGate.distance)checkpoint=previousGate.distance;
   previousGate=gate;
   if(r.waterRecovery>0||r.recoveryAt>0&&r.recoveryAt>=lastTime){
    clearManoeuvre();progress=checkpoint;
   }
   lastTime=time;
   if(r.waterRecovery>0)return {...NEUTRAL};
   progress=road.project(r,progress,step);
   // Ordinary contact or waiting in a queue is not a reset. Reverse first,
   // then use the same checkpoint control as the human only if still pinned.
   if(stuck&&meters(r,stuck)>5)stuck=null;
   const pinned=r.wallContact&&Math.abs(r.speed)<2.1;
   if(pinned&&!stuck)stuck={x:r.x,z:r.z,since:time};
   if(pinned&&time-stuck.since>5&&r.roamRecovery&&time-(r.recoveryAt??-10)>=3&&
      !peers.some(p=>activePeer(r,p)&&meters(p,r.roamRecovery)<4)){
    clearManoeuvre();
    return {...NEUTRAL,recover:true};
   }
   const current=road.sample(progress),look=clamp(4.5+r.speed*.26,4,15);
   const ahead=road.sample(progress+look);
   const gateValid=gate&&[gate.x,gate.z,gate.dx,gate.dz,gate.distance,gate.halfWidth].every(Number.isFinite);
   const gateAhead=gateValid?gate.distance-progress:Infinity;
   const gatePlane=gateValid?(r.x-gate.x)*gate.dx+(r.z-gate.z)*gate.dz:-Infinity;
   const approaching=gateValid&&gateAhead<Math.max(14,r.speed*.55)&&gateAhead>=-9;
   // Pull down to mid-lane before crossing a physical checkpoint. If one was
   // missed at an offset, approach it again from its own local mapped route.
   // At the finish projected metres clamp to the road length. Only the
   // signed distance across the live plane can reveal a terminal miss.
   if(retryGate!==gate||gatePlane<-Math.min(9,gate.distance*.75))retryGate=null;
   if(gateValid&&gateAhead<.25&&gatePlane>.25)retryGate=gate;
   if(retryGate){
    passState.pass=0;
    const behind=road.sample(gate.distance-12);
    const err=angle(Math.atan2(behind.x-r.x,behind.z-r.z)-r.yaw);
    if(Math.abs(err)>Math.PI*.58){
     return backOut(r,peers,angle(err+Math.PI)*2.5);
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
   // Anyone can get around a stationary queue. Only the straight-pass
   // specialists initiate an overtake at normal racing speed.
   const canPass=identity.style==='straight-pass'||(time>1.5&&Math.abs(r.speed)<1);
   const passSide=canPass&&straight&&!approaching?identity.lane:0;
   const previousPass=passState.pass;
   const passing=traffic(r,peers,current,approaching?0:desired,passSide,Math.min(current.width,ahead.width),passState,time);
   if(passing.backUp&&time>=reverseUntil)reverseUntil=time+1.5;
   if(previousPass&&!passState.pass)returnUntil=time+2;
   const transition=!!passState.pass||time<returnUntil;
   lane+=(passing.target-lane)*(1-Math.exp(-step*(transition&&!passState.pass?3.5:6)));
   const mustCentre=approaching&&gatePlane<-.55&&gateAhead<Math.max(12,r.speed*.45)&&(gate.halfWidth<3.5||gate.distance>road.length-325);
   const targetX=mustCentre?gate.x+gate.dx*1.6:ahead.x+Math.cos(ahead.yaw)*lane;
   const targetZ=mustCentre?gate.z+gate.dz*1.6:ahead.z-Math.sin(ahead.yaw)*lane;
   const turn=angle(Math.atan2(targetX-r.x,targetZ-r.z)-r.yaw);
   const offset=meters(current,r);
   if(pinned||r.speed<2.1&&offset>current.width*.22)offTime+=step;else offTime=0;
   if(offTime>.55&&time>=reverseUntil&&(pinned||Math.abs(turn)>1.05)){reverseUntil=time+.88;offTime=0;}
   // Reverse parallel to the road. Turning toward the passing lane while
   // backing up would swing the rear across the opposite curb.
   if(time<reverseUntil)return backOut(r,peers,passState.pass?angle(current.yaw-r.yaw)*6:turn*1.3);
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
   const boost=!transition&&identity.style==='straight-pass'&&throttle&&straight&&!approaching&&Math.abs(turn)<.09&&
    r.speed>14&&r.boost>37&&passing.limit===Infinity&&offset<current.width*.27;
   // Dampen steering on fast lane changes and while merging back. Keep
   // full low-speed steering authority when pulling out from behind a kart.
   const damping=transition&&straight&&(!passState.pass||r.speed>14)
    ?(r.yawRate||0)*.16+1.3*Math.sin(r.yaw-current.yaw):0;
   return {steer:clamp(-turn*2.95+damping,-1,1),throttle,brake,boost,drift:false,reverse:false};
  }
 };
}
