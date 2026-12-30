// Short, non-graphic recovery in Free Protest. All parties remain indexed
// by the crowd. There are no temporary actors or timers outside its clock.
import { requestRescue } from './fieldRescue.mjs';
import { dropEquipment } from './equipmentDrops.mjs';
import { canBoard, handoff, rendezvous, startBoarding, stepBoarding } from './vanBoarding.mjs';
export { handoff };
const duration=6.4;
const release=.74;
// Stay one body width apart. The pull itself adds a lead along the lane,
// so keep the resting depth small enough for the rig's actual arm span.
const spacing=.78;
const distance2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;

export function rescueState() {
  return {knockedOut:0, withdrawn:false, limping:false, supportGrip:0, equipmentDropped:false,
    legHit:/** @type {import('./arcadePhysics.mjs').LegHit|null} */(null),
    extraction:0, careTime:0, recruitAt:0, routeAge:0, delivered:false,
    boarding:0, retiring:false, shuttleSeat:false, shuttlePath:false, boardX:0, boardZ:0, boarded:false, leaving:false, boardRise:0, duck:0,
    evac:/** @type {{patient:number,wing:number,grip:number}|null} */(null),
    crew:/** @type {number[]} */([]), rescueZ:0, retreating:false};
}

export function unavailableOfficer(a) {
  return !!(a?.mounted || a?.withdrawn || (a?.side<0 && a.rescue) || a?.limping || a?.knockedOut || a?.equipmentDropped || a?.evac || a?.boarding);
}

// Keep the struck leg even if the same hit exhausted the balance meter.
// A helper may only start the limp after releasing the original patient.
export function careerKneeHit(s,hit) {
  return !!s.session?.config?.career && hit?.height<=.56;
}

export function legInjury(s,a,hit={side:1,height:.5,angle:0}) {
  if (a?.unit==='fnsh' || careerKneeHit(s,hit)) startRescue(s,a,hit);
}

export function knockDown(s,a) {
  startRescue(s,a,null);
}

function startRescue(s,a,hit) {
  if (s.session?.mode!=='free' || !a || a.faction!=='police' || a.paired || a.held ||
      a.hidden || a.visible===false || unavailableOfficer(a) || a.duel.rejoin || a.immune) return;
  const v=a.duel,limp=!!hit;
  a.extinguishing=null;
  a.legHit=hit;
  if (a.motion) a.motion.limpDistance=0;
  a.limping=limp;
  a.knockedOut=limp ? 0 : duration;
  a.extraction=duration;
  a.supportGrip=a.careTime=a.routeAge=0;
  a.delivered=false;
  if (!limp) dropEquipment(s,a);
  a.rescueZ=Math.max(-69,a.z-4.6);
  a.surge=a.stance=a.shield=a.vx=a.vz=0;
  a.responding=a.closing=a.relocating=a.fallingBack=false;
  v.guard=v.reach=v.yieldTime=v.withdraw=v.flareCue=0;
  if (v.flareSources) v.flareSources.length=0;
  v.action=null;
  v.fall=limp ? 0 : 1.3;
  v.immunity=duration+1;
  v.balance=a.balance=72;
  if (a.condition) Object.assign(a.condition,{kind:limp?'limp':'dazed',source:'stone',remaining:duration,load:1});
  s.notice=limp?'Oficer i lënduar · Ndihmë në ecje':'Oficer i rrëzuar';
  s.noticeTime=1.4;
}

function free(a,s) {
  const c=s.contact,v=a.duel;
  return a.side<0 && !a.mounted && !a.withdrawn && !a.retiring && !a.rescue && v && !v.gripHit && !a.boarding &&
    !a.knockedOut && !a.limping && !a.held && !a.paired && !a.hidden && a.visible!==false &&
    !a.extinguishing && !v.flareCue && !a.injury && !a.eyeSting && !a.slipping && !a.relocating && !a.divert && !a.lightStep &&
    !v.withdraw && !v.rejoin && !v.action && !v.stun && !v.fall && !v.reaction && !v.reach &&
    v.health>35 && a.stamina>18 && a.state!=='stumble' && a.state!=='recover' &&
    c.ownerId!==a.id && c.approachId!==a.id && c.attendingId!==a.id && c.replyId!==a.id &&
    !c.responders?.some(r=>r.id===a.id);
}

function releaseCrew(p,agents,s=undefined) {
  let interrupted=false;
  for (const id of p.crew) {
    const a=agents[id];
    if (a.evac?.patient===p.id) {
      const v=a.duel, hit=v.gripHit;
      a.evac=null;
      a.boarding=0;
      v.gripHit=null;
      if (!s || !hit) continue;
      // Only after detaching can a helper become a patient. Resolve every
      // injured shoulder, including two contacts in the same fixed tick.
      interrupted=true;
      v.rejoin=0;
      if (careerKneeHit(s,hit.legHit)) legInjury(s,a,hit.legHit);
      else if (hit.head || v.fall) knockDown(s,a);
      else if (hit.legHit) legInjury(s,a,hit.legHit);
      // Give the interrupted carry one full recruitment cycle before
      // the newly injured helper can request the same colleagues.
      if (a.extraction) a.recruitAt=s.session.crowd.tick+9;
    }
  }
  // Late in a carry there may only be a fraction of a second left for a
  // replacement to arrive. Allow one approach without extending the route.
  if (interrupted && p.careTime<maxJourney-duration)
    p.extraction=Math.max(p.extraction,duration-.5);
  p.crew.length=0;
  p.supportGrip=0;
  p.routeAge=0;
}

// Choose the least travel to the two shoulder positions. Do not reserve
// a lone officer. Both must still be able to see and reach the patient.
function recruit(crowd,p,s,nearby,clear) {
  const choices=[];
  nearby(crowd,p,6,a=>{
    if (!a.evac && free(a,s) && distance2(a,p)<=36 && clear(s,a,p)) choices.push(a);
  });
  if (choices.length < (p.limping ? 1 : 2)) return;
  let left,right,cost=Infinity;
  for (const a of choices) {
    if (p.limping) {
      const side=p.legHit.side;
      const d=(a.x-p.x-spacing*Math.cos(p.yaw)*side)**2+(a.z-p.z+spacing*Math.sin(p.yaw)*side)**2;
      if (d<cost) { cost=d; left=a; }
      continue;
    }
    for (const b of choices) {
      if (a===b) continue;
      const d=(a.x-p.x+spacing)**2+(b.x-p.x-spacing)**2+(a.z-p.z)**2+(b.z-p.z)**2;
      if (d<cost) { cost=d; left=a; right=b; }
    }
  }
  for (const a of [left,right]) {
    if (!a) continue;
    // The injured side stays against the supporting shoulder even on
    // the turn into the van. Leave the weight-bearing foot clear.
    const wing=p.limping ? -p.legHit.side : a===left?-1:1;
    a.evac={patient:p.id,wing,grip:0};
    a.duel.gripHit=null;
    a.surge=a.stance=a.shield=a.duel.guard=0;
    a.fallingBack=a.responding=a.closing=false;
    p.crew.push(a.id);
  }
}

const laneX = 1.1;
const maxJourney=64;
function turnTo(a,desired,dt,rate) {
  const angle=desired-a.yaw;
  a.yaw+=Math.max(-rate*dt,Math.min(rate*dt,Math.atan2(Math.sin(angle),Math.cos(angle))));
}

function advance(p,agents,s,dt,rankZ) {
  // Move backwards a little to get the fallen rig clear of the line.
  // Once abreast of the van, turn to the pavement with the shoulders
  // across the direction of travel. Both escorts must fit the same gap.
  const {x:stopX,z:stopZ}=rendezvous(s.duel.van);
  // In each street's own frame the police rear is -Z. A march can pass
  // the parked van. In that case retreat for care behind the moving line
  // instead of carrying a patient back through the gathering to the door.
  // A moving rank can catch up during the final sideways walk to the
  // kerb. Finish that crossing only while the door is still abreast or
  // behind. Never turn the patient back toward the crowd to reach it.
  const crossing=p.routeAge>0 && Math.abs(p.z-stopZ)<=1.1;
  const fieldCare=stopZ>p.z+.25 || stopZ>rankZ && !crossing;
  const rear=Math.max(-69,Math.min(p.rescueZ,rankZ-1));
  const resting=fieldCare && p.z<=rear+.2;
  const pulling=fieldCare || !p.limping && p.routeAge<1.7 && p.z>Math.max(stopZ,p.rescueZ)+.2;
  const approach=Math.abs(p.z-stopZ)>1.1 && Math.abs(p.x-stopX)>2;
  const goalX=pulling?p.x:approach?Math.sign(stopX)*laneX:stopX;
  const goalZ=Math.min(p.z,fieldCare ? rear : pulling ? Math.max(p.rescueZ,stopZ) : stopZ);
  const dx=goalX-p.x, dz=goalZ-p.z;
  const near=(p.x-stopX)**2+(p.z-stopZ)**2<.25**2;
  const ready=canBoard(s.duel.van,s.elapsed);
  if ((!pulling || p.limping) && !near && Math.hypot(dx,dz)>.04) {
    const flip=p.limping?-1:1;
    turnTo(p,Math.atan2(dx*flip,dz*flip),dt,2.45);
  }
  const sn=Math.sin(p.yaw), c=Math.cos(p.yaw);
  let together=true;
  p.supportGrip=p.crew.length ? 1 : 0;
  for (const id of p.crew) {
    const a=agents[id], g=a.lineGoal;
    g.x=p.x-spacing*c*a.evac.wing;
    g.z=p.z+spacing*sn*a.evac.wing;
    const reach=distance2(a,g)<.46**2 && distance2(a,p)<1.22**2 && p.extraction<duration-.32;
    a.evac.grip=Math.max(0,Math.min(1,a.evac.grip+(reach?1:-1)*dt*4));
    p.supportGrip=Math.min(a.evac.grip,p.supportGrip);
    if (!reach || a.evac.grip<1) together=false;
  }
  if (resting) return true;
  // At the kerb a shoulder slot may fall beyond the lane. A crew that
  // already carried the patient here can finish from either side, while
  // still in arm's reach. Never advance the patient on a partial grip.
  if (!together && !(near && p.routeAge>0 &&
      p.crew.every(id=>distance2(agents[id],p)<1.22**2))) return;
  p.routeAge+=dt;
  if (!fieldCare && near) {
    if (ready) startBoarding(p,agents,s.duel.van);
    return;
  }
  // Hold short of the bay if the vehicle is temporarily unavailable.
  if (!ready && !approach && !pulling && Math.abs(p.x)>laneX) return;
  p.lineGoal.x=goalX;
  p.lineGoal.z=goalZ;
  const lead=Math.min(1,.3/Math.max(.01,Math.hypot(dx,dz)));
  for (const id of p.crew) {
    const g=agents[id].lineGoal;
    g.x+=dx*lead;
    g.z+=dz*lead;
  }
}

export function stepRescue(crowd,frame,dt,nearby,clear) {
  const s=frame.blockers ?? frame.recovery;
  if (!s?.session?.field || !(dt>0)) return;
  const rankZ=(frame.focus ?? s.session.director.focus).z-(frame.ground || 0)-(crowd.rankGap || 1.75);
  for (const p of crowd.agents) {
    if (p.side>0) break;
    if (!p.extraction) continue;
    const v=p.duel;
    if (p.boarding) {
      stepBoarding(p,crowd,s,dt,releaseCrew);
      continue;
    }
    p.careTime+=dt;
    p.lineGoal.x=p.x;
    p.lineGoal.z=p.z;
    if (p.crew.length && p.crew.some(id=>{
      const a=crowd.agents[id];
      return !free(a,s) || a.evac?.patient!==p.id || !clear(s,p,a) || distance2(p,a)>49;
    })) releaseCrew(p,crowd.agents,s);
    else if (!p.crew.length && crowd.tick>=p.recruitAt && p.extraction>2 && (crowd.tick+p.id)%8===0)
      recruit(crowd,p,s,nearby,clear);
    const career=s.session.config?.career;
    // Walk unaided only after giving a nearby shoulder the first chance.
    // The rear-only route and the door queue stay the same in both cases.
    const solo=career && p.limping && !p.crew.length && p.careTime>=1;
    const resting=(p.crew.length || solo) && advance(p,crowd.agents,s,dt,rankZ);
    // Once the door is reserved, only its clock may release these actors,
    // including a group that reached the kerb on its last travel tick.
    if (p.boarding) continue;
    // The initial recovery window remains bounded if a team never gets
    // there. An established grip buys travel time, also bounded in case
    // a moving obstruction closes a previously clear route.
    const travelling=!resting && (p.crew.length || solo) && p.routeAge>0 && p.careTime<maxJourney;
    // A destroyed van, a line already beyond the bay or a blocked carry
    // must not turn into recovery on the spot or a walk back into the crowd.
    if (career && (p.careTime>=maxJourney || p.careTime>=duration && (!travelling || s.duel.van?.charred))) {
      if (requestRescue(s,p.id,'evacuation')) {
        releaseCrew(p,crowd.agents);
        p.limping=false;
        p.legHit=null;
        p.extraction=p.knockedOut=0;
      } else p.extraction=Math.max(p.extraction,2.3);
      continue;
    }
    p.extraction=Math.max(travelling?2.3:0,p.extraction-dt);
    if (!p.limping) {
      p.knockedOut=p.extraction;
      v.fall=Math.min(p.knockedOut,Math.max(.82,v.fall));
    }
    if (p.extraction>release) {
      v.immunity=Math.max(v.immunity,p.extraction+.4);
      if (p.condition) p.condition.remaining=Math.max(p.condition.remaining,p.extraction);
      continue;
    }
    releaseCrew(p,crowd.agents);
    if (p.extraction) continue;
    p.limping=p.equipmentDropped=false;
    p.legHit=null;
    v.rejoin=2.4;
    v.balance=p.balance=72;
    p.regroupRest=1.6;
  }
}

export function rescueVelocity(a,frame,dt) {
  if (!(dt>0)) return;
  const p=a.evac && (frame.blockers ?? frame.recovery)?.session.crowd.agents[a.evac.patient];
  const x=a.lineGoal.x-a.x,z=a.lineGoal.z-a.z;
  const walking=a.limping && !a.crew?.length ? .76 : 1.08;
  const speed=Math.min(5,(p?3.65:a.limping?walking:1.38)/Math.max(.01,Math.hypot(x,z)));
  const mix=1-Math.exp(-12*dt);
  a.vx+=(x*speed-a.vx)*mix;
  a.vz+=(z*speed-a.vz)*mix;
  // Once abreast of the door, brace against residual crowd velocity.
  // Overshooting it would require the team to reverse the retreat.
  if (!p) a.vz=Math.min(0,Math.max(z/dt,a.vz));
  if (!p && !x && !z) a.vx=a.vz=0;
  if (p) turnTo(a,p.limping ? p.yaw : Math.atan2(a.x-p.x,a.z-p.z),dt,6.4);
}
