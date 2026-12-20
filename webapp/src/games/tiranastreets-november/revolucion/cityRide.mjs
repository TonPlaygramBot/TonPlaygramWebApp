import { clearBays } from './districtLife.mjs';
// Karts live in world coordinates. Their positions survive district frame
// changes but never enter a chapter save. Angles rotate local -Z in Three.
import { districts, directionsTo, refreshGuide, gatheringAt, openParking, openStreetAt, toLocal, toWorld, walkCity } from './cityWalk.mjs';
import { stepCamera } from './sessionCamera.mjs';

const wrap = angle => Math.atan2(Math.sin(angle),Math.cos(angle));
const clamp = (v,min,max) => Math.min(max,Math.max(min,v));
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const approach = (a,b,delta) => a + clamp(b-a,-delta,delta);
const reach = 3.35;
const fleet = /** @type {const} */ (['sedan','van','hatch']);

/** @typedef {{id:number,x:number,y:number,z:number,yaw:number}} Kart */
/** @typedef {{x:number,y:number,z:number,yaw:number,speed:number,distance:number,unit:'Shqiponja'|'Operacionalja',kind:'kart'|'sedan'|'van'|'hatch'}} Pursuer */

// Free Protest still needs road names and the open street network, but
// never allocates civilian kart bays. Police karts belong to supportKart.
export function createFootTravel() {
  return {
    parked:/** @type {Kart[]} */ ([]), near:/** @type {number[]} */ ([]), active:-1, speed:0, distance:0, steer:0,
    braking:false, rear:false, viewYaw:0, freeLook:0, refresh:0, cooldown:0, contact:0,
    chasers:/** @type {Pursuer[]} */ ([]), runs:0, escaped:0, next:0,
    trail:/** @type {Array<{x:number,y:number,z:number,at:number}>} */ ([]), notice:'', timer:0
  };
}

/** @type {Kart[] | undefined} */
let parking;
export function createRide(district) {
  if (!parking) {
    // One reachable from each initial spawn and a second at the far end.
    const bays = districts.flatMap((d,i) => [
      {...toWorld(i,{x:2.8,z:-1.4}), yaw:d.yaw},
      {...toWorld(i,{x:-4.8,z:-67}), yaw:d.yaw+Math.PI}
    ]);
    parking = [...bays,...openParking()].map((p,id)=>({...p,id}));
  }
  const r = createFootTravel();
  r.parked = parking.slice();
  updateBays(r,districts[district]);
  return r;
}

function updateBays(r,p) {
  r.refresh = .18;
  const list = r.near;
  list.length = 0;
  const sq = k => (k.x-p.x)**2 + (k.z-p.z)**2;
  for (const k of r.parked) {
    const d = sq(k);
    if (d > 75**2) continue;
    let i=list.length;
    while (i && sq(r.parked[list[i-1]]) > d) i--;
    if (i >= 5) continue;
    list.splice(i,0,k.id);
    if (list.length>5) list.pop();
  }
}

export function updateParking(s,dt) {
  const t=s.tour, r=t?.ride;
  if (!r?.parked.length) return;
  r.timer=Math.max(0,r.timer-dt);
  r.cooldown=Math.max(0,r.cooldown-dt);
  if ((r.refresh-=dt)<=0) updateBays(r,toWorld(t.district,s.player));
  if (r.active>=0 && t.destination>=0 && (t.time-=dt)<=0) {
    refreshGuide(t,s.player);
    t.nearby=t.next.distance<3?t.destination:-1;
    t.time=.1;
  }
}

function canBoard(s,k,p) {
  if (!k || gap(k,p)>reach || s.contact.risk || s.outcome || s.session.camera.kind==='spectator' ||
      s.duel.player.action || s.slip.age>=0 || s.session.item.phase==='passing' || s.art || s.cheer.age>=0) return false;
  // Don't board across a wall on adjacent parallel streets.
  const i=s.tour.district, there=toLocal(i,k);
  const point=walkCity(i,s.player,there,true);
  return gap(there,point)<.1;
}

export function rideHUD(s) {
  const t=s.tour;
  /** @type {ReturnType<typeof createRide> | null} */
  const r=t?.ride;
  if (!r || s.session.camera.kind==='spectator') return null;
  const i=t.district, camera=s.session.camera;
  const p=toWorld(i,s.player), driving=r.active>=0;
  const k=r.parked[driving?r.active:r.near[0]];
  const destination=gatheringAt(i,s.player);
  const yaw=camera.yaw + (driving && r.rear?Math.PI:0);
  const bearing = point => wrap(Math.atan2(point.x-p.x,p.z-point.z)+districts[i].yaw-yaw);
  const origin=destination>=0?destination:i;
  const target=t.destination>=0?t.destination:districts.reduce((best,d,j)=>
    j!==origin && (best<0 || gap(d,p)<gap(districts[best],p)) ? j : best,-1);
  const course=t.walking && (driving || t.destination<0) && target>=0 ? directionsTo(i,s.player,target,true) : null;
  return {
    driving, joinOnPark:destination>=0 && (t.destination<0 || (t.destination===destination && t.report?.district!==destination)),
    bend:driving && t.destination>=0 && t.nearby!==t.destination ? t.bend : null,
    available:!driving && canBoard(s,k,p), distance:k?Math.ceil(gap(k,p)):-1,
    angle:k?bearing(k):0, speed:Math.round(r.speed*3.6), brake:r.braking,
    message:r.timer>0?r.notice:'', street:destination>=0?districts[destination].short:openStreetAt(i,s.player),
    district:destination>=0?districts[destination].short:'', pursuit:r.chasers.length, contact:r.contact,
    units:r.chasers.map(a=>({unit:a.unit,angle:bearing(a),distance:Math.round(gap(a,p))})),
    guide:!course?null:{name:districts[target].short,angle:wrap(course.yaw-yaw),meters:Math.ceil(course.distance)}
  };
}

function notice(r,text) {
  r.timer=2.2;
  r.notice=text;
}

// walkOut packs the current equipment and ends transient actions, just as
// for a walking exit. The actual player stays in the current district frame.
export function changeRide(s,walkOut,endTraffic) {
  const t=s.tour, r=t?.ride;
  if (!r?.parked.length || s.outcome) return false;
  if (r.active>=0) {
    if (Math.abs(r.speed)>1) {
      r.braking=true;
      return true;
    }
    return park(s);
  }
  const i=t.district, p=toWorld(i,s.player);
  updateBays(r,p);
  const k=r.parked[r.near[0]];
  if (!canBoard(s,k,p) || !walkOut(s,t.destination)) return false;
  endTraffic(s);
  // Copy on pickup. The shared initial positions are immutable.
  r.parked[k.id]={...k};
  r.active=k.id;
  t.time=0;
  r.speed=r.distance=r.steer=r.contact=r.freeLook=0;
  r.braking=r.rear=false;
  r.next=0;
  r.trail.length=0;
  r.trail.push({x:k.x,y:k.y,z:k.z,at:0});
  r.runs++;
  r.timer=0;
  const l=toLocal(i,k), c=s.session.camera;
  Object.assign(s.player,{x:l.x,z:l.z,vx:0,vz:0});
  t.y=l.y;
  s.sprinting=false;
  s.session.playerYaw=k.yaw-districts[i].yaw;
  r.viewYaw=c.yaw=wrap(-s.session.playerYaw);
  if(c.kind==='follow') c.pitch=-.32;
  s.events.push('carDoor');
  return true;
}

function park(s) {
  const t=s.tour, r=t.ride, k=r.parked[r.active], p=s.player, i=t.district;
  const yaw=k.yaw-districts[i].yaw;
  let exit;
  for(const offset of [-Math.PI/2,Math.PI/2,Math.PI,0]) {
    const dest={x:p.x-1.65*Math.sin(yaw+offset),z:p.z-1.65*Math.cos(yaw+offset)};
    const l=clearBays(t,p,walkCity(i,p,dest,true));
    if (gap(p,l)>1.1) { exit=l;break; }
  }
  if (!exit) {
    notice(r,'Move to open space');
    r.braking=false;
    return false;
  }
  p.x=exit.x;
  p.z=exit.z;
  p.vx=p.vz=0;
  t.y=exit.y;
  t.leftLane=true;
  // Keep an explicit walk through a short ride and a mid-route stop.
  // Parking in the selected gathering still resumes the local scene.
  // A photo assignment needs the walking camera and the crew at this
  // location. Keep the marked walk until Turi explicitly joins or leaves.
  if (gatheringAt(i,p)===t.destination && t.report?.district!==t.destination) t.destination=-1;
  refreshGuide(t,p);
  r.active=-1;
  r.rear=false;
  r.chasers.length=r.trail.length=0;
  r.contact=r.steer=r.speed=0;
  if (s.session.camera.kind==='follow') s.session.camera.pitch=-.45;
  r.braking=false;
  r.refresh=t.time=0;
  s.events.push('carDoor');
  return true;
}

// Followers use the recorded drive line, including turns and bridge height.
// Bounded by distance sampled, not time or frame rate. No shortcuts through
// buildings. The second car stays behind the first, even while reversing.
function chase(s,r,k,dt) {
  const trail=r.trail;
  if (r.distance-trail[trail.length-1].at>=.65) {
    trail.push({x:k.x,y:k.y,z:k.z,at:r.distance});
    if (trail.length>160) trail.shift();
  }
  if (r.cooldown) return;
  if (r.chasers.length<2 && r.distance>=r.next+(r.chasers.length?33:17)) {
    const n=r.chasers.length;
    const first=trail.find(point=>point.at>=r.distance-(n?32:16));
    if (first && gap(k,first)>9 && r.chasers.every(c=>gap(c,first)>6)) {
      const car=(r.runs+r.escaped-1)%fleet.length;
      const firstUnit=(r.runs+r.escaped)%2===1?'Shqiponja':'Operacionalja';
      const secondUnit=firstUnit==='Shqiponja'?'Operacionalja':'Shqiponja';
      r.chasers.push({unit:n?secondUnit:firstUnit,
        kind:n?fleet[car]:'kart',x:first.x,y:first.y,z:first.z,yaw:k.yaw,distance:first.at,speed:5});
      s.events.push('passBy');
    }
  }
  let ahead=r.distance;
  for (let n=0;n<r.chasers.length;n++) {
    const c=r.chasers[n];
    const slack=ahead-c.distance-(n?7:3.2);
    const max=n?14.4:15.3;
    c.speed=approach(c.speed,clamp(slack*1.85,0,max),dt*10.5);
    c.distance+=Math.min(Math.max(0,slack),c.speed*dt);
    ahead=c.distance;
    let j=1;
    while(j<trail.length-1 && trail[j].at<c.distance) j++;
    const a=trail[j-1], b=trail[j];
    const f=clamp((c.distance-a.at)/(b.at-a.at),0,1);
    c.x=a.x+(b.x-a.x)*f;
    c.z=a.z+(b.z-a.z)*f;
    c.y=a.y+(b.y-a.y)*f;
    c.yaw+=wrap(Math.atan2(a.x-b.x,a.z-b.z)-c.yaw)*(1-Math.exp(-8*dt));
  }
  const lead=r.chasers[0];
  if (!lead) return;
  if (r.distance-lead.distance>58 && gap(k,lead)>37) {
    r.escaped++;
    r.chasers.length=0;
    r.contact=0;
    r.cooldown=14;
    r.next=r.distance;
    notice(r,'Clear · +4 s sprint');
    s.boost=Math.min(15,s.boost+4);
    s.events.push('encore');
    return;
  }
  r.contact=clamp(r.contact+(r.distance-lead.distance<4 && Math.abs(r.speed)<3?dt/3:-dt),0,1);
  if (r.contact>=1) {
    r.braking=true;
    r.cooldown=8;
    notice(r,'Patrol stop');
    s.events.push('brake');
  }
}

export function drive(s,input,dt) {
  const t=s.tour, r=t.ride, k=r.parked[r.active], c=s.session.camera, i=t.district, p=s.player;
  if (!(dt>0) || !k || s.outcome) return;
  r.rear=!!input.rear;
  stepCamera(c,p,input,dt);
  const steer=clamp(input.x||0,-1,1);
  const throttle=clamp(input.gas?1:input.y||0,-1,1);
  const brake=r.braking || input.brake;
  r.steer=approach(r.steer,steer,dt*5.5);
  const desired=brake?0:throttle*(throttle<0?6:20);
  const slowing=desired*r.speed<0;
  r.speed=approach(r.speed,desired,dt*(brake?19:slowing?15:throttle?8:4));
  if (r.braking && Math.abs(r.speed)<.1) return void park(s);
  const turn=clamp(Math.abs(r.speed)*.65,0,1)*clamp(2.45-.074*Math.abs(r.speed),.95,2.15);
  k.yaw=wrap(k.yaw-r.steer*turn*Math.sign(r.speed)*dt);
  const angle=k.yaw-districts[i].yaw;
  const wanted={x:p.x-Math.sin(angle)*r.speed*dt,z:p.z-Math.cos(angle)*r.speed*dt};
  const next=clearBays(t,p,walkCity(i,p,wanted,true,false),true);
  const moved=gap(p,next);
  // Retain a low rolling speed along a kerb so steering always frees a kart.
  if (moved<.52*Math.abs(r.speed)*dt) r.speed=clamp(r.speed,-2.5,2.5);
  p.vx=(next.x-p.x)/dt;
  p.vz=(next.z-p.z)/dt;
  p.x=next.x;
  p.z=next.z;
  t.y=next.y;
  Object.assign(k,toWorld(i,next));
  r.distance+=moved;
  s.session.playerYaw=angle;
  if (Math.abs(wrap(c.yaw-r.viewYaw))>.00001) r.freeLook=1.6;
  r.freeLook=Math.max(0,r.freeLook-dt);
  if (!r.freeLook && c.kind!=='orbit') c.yaw=wrap(c.yaw+wrap(-angle-c.yaw)*(1-Math.exp(-7*dt)));
  r.viewYaw=c.yaw;
  chase(s,r,k,dt);
}
