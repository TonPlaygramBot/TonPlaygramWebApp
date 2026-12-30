import { vanBayFor, vanPose, vanDoorway as door, vanLit } from './parkedVan.mjs';

// One door per district. The street ends at |x|=8.7. Only the patient and
// the helpers actually holding them can follow the short path beyond it.
const kerb=-3.36, inside=-.08;
const toward=bay=>bay.yaw-Math.PI/2;
export function rendezvous(van) {
  const bay=vanBayFor(van?.district);
  return {x:bay.x+Math.cos(bay.yaw)*kerb,z:kerbZ(van)};
}
export const handoff=Object.freeze(rendezvous(undefined));
export function kerbZ(van) {
  const bay=vanBayFor(van?.district);
  return bay.z+Math.cos(bay.yaw)*door.z;
}
const enter=2.8, shut=.55, returnCrew=4.25, treatment=6;
const ease=(x,a,b)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};

export function canBoard(van,time) {
  return van && !van.charred && !van.fire && !van.transit && van.doorOwner==null && !vanLit(van,time);
}

function reserve(a) {
  a.boardX=a.x;
  a.boardZ=a.z;
  a.boarding=Number.EPSILON;
  a.shield=a.stance=a.surge=a.vx=a.vz=0;
  a.slipAge=-1;
  a.state=a.knockedOut ? 'react' : 'walk';
}

export function startBoarding(p,agents,van) {
  van.doorOwner=p.id;
  reserve(p);
  for (const id of p.crew) reserve(agents[id]);
}

// Use the local normal of the actual panel. This also keeps both shoulder
// positions parallel to the van when the parent street rotates.
function moveTo(a,x,z,dt,yaw) {
  a.vx=(x-a.x)/dt;
  a.vz=(z-a.z)/dt;
  a.x=x;
  a.z=z;
  const d=yaw-a.yaw;
  a.yaw+=Math.atan2(Math.sin(d),Math.cos(d))*(1-Math.exp(-9*dt));
}

function cross(p,t,dt,exit,bay) {
  const u=ease(t,0,enter);
  const edge=kerb, c=Math.cos(bay.yaw);
  const x=edge+(inside-edge)*u;
  const align=ease(t,0,.75);
  moveTo(p,bay.x+c*x+(p.boardX-bay.x-c*edge)*(1-align),
    bay.z+c*door.z+(p.boardZ-bay.z-c*door.z)*(1-align),dt,
    toward(bay)+(exit || p.knockedOut ? Math.PI : 0));
  p.boardRise=door.stepY*ease(x,door.stepX-.46,door.stepX)+
    (door.floor-door.stepY)*ease(x,door.stepX,door.x+.09);
  p.duck=ease(x,door.stepX-.69,door.stepX);
  return x;
}

function accompany(p,agents,t,x,dt,bay) {
  // Hands separate at the running board. Helpers step back on the pavement
  // instead of either following through the bodywork or snapping to the lane.
  const c=Math.cos(bay.yaw);
  const contact=1-ease(x,door.stepX-.49,door.x+.13);
  const align=ease(t,0,.96)*(1-ease(t,enter-.42,returnCrew));
  p.supportGrip=contact;
  for (const id of p.crew) {
    const a=agents[id];
    const z=door.z+(p.limping?-1:1)*.78*a.evac.wing;
    const edge=Math.min(x,door.stepX-.46);
    a.evac.grip=contact;
    a.boarding=t;
    moveTo(a,a.boardX+align*(bay.x+c*edge-a.boardX),
      a.boardZ+align*(bay.z+c*z-a.boardZ),dt,
      t>enter ? toward(bay)+Math.PI : p.limping ? toward(bay) : Math.atan2(a.x-p.x,a.z-p.z));
  }
}

// Shared fixed-clock passage in both directions. The officer is concealed
// only behind a shut door. A second patient can enter during treatment.
export function stepBoarding(p,crowd,s,dt,releaseCrew) {
  const van=s.duel.van;
  const bay=vanPose(van);
  p.boarding+=dt;
  const t=p.boarding;
  if (p.boarded) {
    if (p.crew.length) {
      accompany(p,crowd.agents,t,inside,dt,bay);
      if (t>=returnCrew) {
        releaseCrew(p,crowd.agents);
        p.limping=false;
        delete van.doorOwner;
      }
    }
    if (p.withdrawn) {
      // A medical passenger stays off the grid. Helpers still finish
      // backing away before releasing this door to the next patient.
      if (!p.crew.length) {
        if (van.doorOwner===p.id) delete van.doorOwner;
        p.limping=false;
        p.boarding=p.extraction=0;
      }
      return;
    }
    if (van.charred ? van.doorOwner!=null :
        p.shuttleSeat && van.withdrawal || t<enter+shut+treatment || !canBoard(van,s.elapsed)) return;
    van.doorOwner=p.id;
    p.boarded=p.hidden=false;
    p.leaving=true;
    p.boarding=Number.EPSILON;
    p.yaw=toward(bay)+Math.PI;
    p.state='walk';
    return;
  }
  if (p.leaving) {
    van.doorOpen=ease(t,0,shut)*(1-ease(t,enter-.95,enter-.25));
    cross(p,enter-Math.max(0,t-shut),dt,true,bay);
    if (t<enter+shut) return;
    delete van.doorOwner;
    p.boarding=p.extraction=0;
    p.leaving=p.shuttleSeat=false;
    p.duel.rejoin=2.4;
    p.regroupRest=1.6;
    return;
  }
  van.doorOpen=ease(t,0,.65)*(1-ease(t,enter,enter+shut));
  const x=cross(p,t,dt,false,bay);
  accompany(p,crowd.agents,t,x,dt,bay);
  if (p.knockedOut) p.duel.fall=.82;
  if (t<enter+shut) return;
  p.boarded=p.hidden=true;
  if (p.shuttleSeat) {
    // Able officers have no helpers to release. The next person can
    // use the door as soon as it shuts, without counting a medical visit.
    delete van.doorOwner;
    if (p.retiring) {
      // An able officer leaving duty is neither a medical evacuation nor
      // a temporary passenger coming back with the next shuttle.
      p.withdrawn=p.inTransit=true;
      p.shuttleSeat=p.fallingBack=false;
      p.boarding=p.extraction=0;
    }
    return;
  }
  p.delivered=true;
  p.legHit=null;
  crowd.evacuated++;
  p.knockedOut=p.duel.fall=0;
  p.equipmentDropped=false;
  if (s.session?.config?.career) {
    p.withdrawn=p.inTransit=true;
    return;
  }
  p.duel.health=Math.max(p.duel.health,65);
  p.stamina=Math.max(p.stamina,60);
  p.duel.balance=p.balance=72;
  if (p.condition) {
    p.condition.remaining=p.condition.load=0;
    p.condition.kind=p.condition.source='';
  }
}
