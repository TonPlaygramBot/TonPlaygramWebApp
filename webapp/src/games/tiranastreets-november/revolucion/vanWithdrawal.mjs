// The van carrying a retiring detail never takes a detainee. Keep its own
// district-local transfer on the crowd clock, including on adjacent streets.
import { routeToVan } from './custody.mjs';
import { canBoard, rendezvous, startBoarding } from './vanBoarding.mjs';
import { vanBayFor, vanLit, vanDoorway } from './parkedVan.mjs';

const seats=2;
export function rallyVan(line,van) {
  if (van.withdrawal || van.charred || van.fire) return;
  // Stop at the end of the verified verge when the destination belongs
  // to another street. A van never cuts across the city or the gathering.
  const limit=van.district===3 ? -50 : -68;
  const goal=van.district===4 ? -61.8 : Math.max(limit,-line.gate.depth);
  van.withdrawal={goal,label:line.gate.name,phase:'collect',age:0,waiting:[],seated:[],stop:rendezvous(van)};
}

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function approachDoor(walker,a,s,stop,dt) {
  walker.retry-=dt;
  if (walker.retry<=0) {
    walker.path=routeToVan(s,a,stop);
    walker.retry=.85;
  }
  if (walker.path.length>1 && gap(a,walker.path[0])<.4) walker.path.shift();
  a.shuttlePath=!!walker.path.length;
  if (a.shuttlePath) Object.assign(a.lineGoal,walker.path[0]);
}

function boardOfficer(a,crowd,v) {
  a.shuttlePath=false;
  a.shuttleSeat=true;
  a.extraction=1;
  startBoarding(a,crowd.agents,v);
}

function canRetire(a) {
  return a?.side<0 && !a.hidden && a.visible!==false && !a.withdrawn && !a.mounted &&
    !a.extraction && !a.boarding && !a.inTransit && !a.evac && !a.rescue && !a.extinguishing &&
    !a.paired && !a.held && !a.limping && !a.knockedOut && !a.equipmentDropped;
}

// Career disarmament and the last officers on a depleted street share
// the existing single door. Keep moving on the crowd clock, with no
// second roster or teleport across obstructions.
export function withdrawToVan(s,a) {
  const crowd=s.session?.crowd, van=s.duel?.van;
  if (!s.session?.config?.career || !van || van.charred || !crowd?.line ||
      !canRetire(a) || a.retiring || crowd.agents[a.id]!==a) return false;
  const waiting=crowd.line.retirements ??= [];
  waiting.push({id:a.id,path:[],retry:0,stop:rendezvous(van)});
  a.retiring=a.fallingBack=a.shuttlePath=true;
  a.lineGoal.x=a.x;
  a.lineGoal.z=a.z;
  a.surge=a.stance=0;
  a.closing=a.responding=false;
  return true;
}

function returnToVan(crowd,s,v,dt) {
  const waiting=crowd.line.retirements;
  for (let i=waiting.length-1;i>=0;i--) {
    const walker=waiting[i], a=crowd.agents[walker.id];
    // Keep the kerb reserved until the door has shut behind this passenger.
    if (a.shuttleSeat && a.boarding) continue;
    if (a.withdrawn) {
      waiting.splice(i,1);
    } else if (v.charred || !canRetire(a)) {
      a.retiring=a.shuttlePath=a.fallingBack=false;
      waiting.splice(i,1);
    } else if (gap(a,walker.stop)<.43 && canBoard(v,s.elapsed)) {
      boardOfficer(a,crowd,v);
    } else {
      a.fallingBack=true;
      approachDoor(walker,a,s,walker.stop,dt);
      // A blocked route or burning van must never push an officer through
      // a wall or across the threshold before the door is available.
      if (!a.shuttlePath || v.fire) {
        a.shuttlePath=true;
        a.lineGoal.x=a.x;
        a.lineGoal.z=a.z;
      }
    }
  }
}

function walkToDoor(crowd,s,v,w,dt) {
  // Call a small detail from the rank only once, then follow live routes
  // around the vehicles. A responder can drop out to help a fallen peer.
  if (!w.age) {
    const available=crowd.agents.filter(a=>a.fallingBack && !a.retiring && a.unit==='fnsh' && !a.boarding && !a.hidden);
    available.sort((a,b)=>gap(a,w.stop)-gap(b,w.stop) || a.id-b.id);
    for (const a of available.slice(0,3)) w.waiting.push({id:a.id,path:[],retry:0});
  }
  w.age+=dt;
  for (let i=w.waiting.length-1;i>=0;i--) {
    const walker=w.waiting[i],a=crowd.agents[walker.id];
    if (a.retiring) {
      w.waiting.splice(i,1);
      continue;
    }
    if (!a.fallingBack || a.evac || a.extraction || a.hidden || a.boarding || w.seated.length>=seats || w.age>=19.5) {
      a.shuttlePath=false;
      w.waiting.splice(i,1);
      continue;
    }
    if (gap(a,w.stop)<.43 && canBoard(v,s.elapsed)) {
      boardOfficer(a,crowd,v);
      w.seated.push(a.id);
      w.waiting.splice(i,1);
      continue;
    }
    approachDoor(walker,a,s,w.stop,dt);
  }
  if (w.waiting.length || v.doorOwner!=null || v.doorOpen) return;
  if (!w.seated.length) { delete v.withdrawal; return; }
  if (vanLit(v,s.elapsed)) return;
  const bay=vanBayFor(v.district);
  v.transit={...bay};
  w.phase='out';
  w.age=0;
  if (s.events && !s.contact?.risk) {
    s.notice='FNSH · Tërheqje · '+w.label;
    s.noticeTime=2;
    s.events.push('carDoor');
  }
}

export function stepWithdrawal(crowd,frame,dt) {
  const s=frame.blockers ?? frame.recovery,v=s?.duel?.van,w=v?.withdrawal;
  if (!v || !(dt>0) || s.paused) return;
  if (crowd.line?.retirements?.length) returnToVan(crowd,s,v,dt);
  if (!w) return;
  if (v.charred) {
    for (const walker of w.waiting) crowd.agents[walker.id].shuttlePath=false;
    delete v.withdrawal;
    return;
  }
  if (v.fire) return;
  if (w.phase==='collect') return walkToDoor(crowd,s,v,w,dt);
  if (vanLit(v,s.elapsed)) return;
  const bay=vanBayFor(v.district), pose=v.transit;
  if (w.phase==='guard') {
    if ((w.age+=dt)>6) { w.phase='back'; w.age=0; }
    return;
  }
  const outward=w.phase==='out';
  const duration=Math.max(3,Math.abs(w.goal-bay.z)/4.5);
  const t=Math.min(1,(w.age+dt)/duration);
  const q=t*t*(3-2*t);
  const z=bay.z+(w.goal-bay.z)*(outward?q:1-q);
  const visitor=frame.blockers?s.player:frame.camera;
  if (visitor && Math.abs(visitor.x-bay.x)<bay.halfWidth+.44 &&
      Math.abs(visitor.z-z)<bay.halfDepth+.44 && (visitor.z-pose.z)*(z-pose.z)>0) return;
  pose.z=z;
  w.age+=dt;
  for (const a of crowd.agents) if (a.side<0 && a.boarded) a.z=pose.z+Math.cos(bay.yaw)*vanDoorway.z;
  if (t<1) return;
  if (outward) { w.phase='guard'; w.age=0; }
  else {
    // Normal boarding releases the passengers one at a time on return.
    delete v.transit;
    delete v.withdrawal;
  }
}
