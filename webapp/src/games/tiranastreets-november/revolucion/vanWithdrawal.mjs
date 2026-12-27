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
function walkToDoor(crowd,s,v,w,dt) {
  // Call a small detail from the rank only once, then follow live routes
  // around the vehicles. A responder can drop out to help a fallen peer.
  if (!w.age) {
    const available=crowd.agents.filter(a=>a.fallingBack && a.unit==='fnsh' && !a.boarding && !a.hidden);
    available.sort((a,b)=>gap(a,w.stop)-gap(b,w.stop) || a.id-b.id);
    for (const a of available.slice(0,3)) w.waiting.push({id:a.id,path:[],retry:0});
  }
  w.age+=dt;
  for (let i=w.waiting.length-1;i>=0;i--) {
    const walker=w.waiting[i],a=crowd.agents[walker.id];
    if (!a.fallingBack || a.evac || a.extraction || a.hidden || a.boarding || w.seated.length>=seats || w.age>=19.5) {
      a.shuttlePath=false;
      w.waiting.splice(i,1);
      continue;
    }
    if (gap(a,w.stop)<.43 && canBoard(v,s.elapsed)) {
      a.shuttlePath=false;
      a.shuttleSeat=true;
      a.extraction=1;
      startBoarding(a,crowd.agents,v);
      w.seated.push(a.id);
      w.waiting.splice(i,1);
      continue;
    }
    walker.retry-=dt;
    if (walker.retry<=0) {
      walker.path=routeToVan(s,a,w.stop);
      walker.retry=.85;
    }
    if (walker.path.length>1 && gap(a,walker.path[0])<.4) walker.path.shift();
    a.shuttlePath=!!walker.path.length;
    if (a.shuttlePath) Object.assign(a.lineGoal,walker.path[0]);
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
  if (!w || !(dt>0) || s.paused) return;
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
