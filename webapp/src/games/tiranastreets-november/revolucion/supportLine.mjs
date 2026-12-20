// A district keeps its own formation. All destinations stay in its authored
// play lane. The nearest civic approach supplies a direction and a name,
// never a path across a building or a teleport to another gathering.
import {districts,toLocal,toWorld} from './cityWalk.mjs';
import {routeFor} from './route.mjs';
import {refillSpan} from './waterCycle.mjs';

const approaches = [
  ['Kryeministria',routeFor(4)],
  ['Teatri',toWorld(3,{x:0,z:-57})],
  ['Kuvendi',toWorld(4,{x:0,z:-51.1})],
  ['Bashkia',toWorld(5,{x:0,z:-54})],
  ['Ministria e Arsimit',toWorld(6,{x:0,z:-60})]
];
function gate(index) {
  let best=Infinity, name='', depth=0;
  for (const [label,point] of approaches) {
    const q=toLocal(index,point);
    // Only rank approaches reachable behind the line. The vehicle must
    // never turn through the crowd to get to a closer cross street.
    if (q.z>=-24) continue;
    const d=q.x*q.x+(q.z+18)**2;
    if (d>=best) continue;
    best=d;
    name=label;
    depth=-q.z;
  }
  return {name,depth};
}
export function supportLine(index) {
  return {gate:gate(districts[index] ? index : 0), time:0, ready:true, stagger:0, age:0,
    officersHurt:0, marchersHurt:0, regroup:0, regroupReady:true, recallPatrols:false,
    joined:0, assembling:false, party:/** @type {number[]} */ ([])};
}
const wait=2, retreat=5, hold=8, total=wait+2*retreat+hold;
const smooth=t=>t*t*(3-2*t);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

// One hurt actor can regroup alone. The wider group only yields after
// confirmed losses among several members, or after a vehicle is disabled.
function strained(line,trucks) {
  if (line.officersHurt>5) return true;
  let loss=0;
  for (const t of trucks) {
    if (t.reserveUnit || t.offStreet || t.visible===false || t.painted) continue;
    if (t.recovery>0) return true;
    if (t.energy<=2 || t.flareContacts?.length>=4) loss++;
  }
  return loss>=2;
}

// Count identities, not projectiles, and keep each side's threshold
// independent. The two movements may overlap but never reset each other.
function countInjuries(line,agents) {
  line.marchersHurt=line.officersHurt=0;
  for (const a of agents) {
    if (a.hidden || a.visible===false || a.held || a.helper) continue;
    if (a.knockedOut || a.injury>0 || a.duel?.health<=48 || a.condition?.load>=.24 ||
        a.duel?.withdraw>0 && a.duel.flareCue>0) {
      if (a.side<0) line.officersHurt++;
      else line.marchersHurt++;
    }
  }
}

function retreatMarchers(line,agents,s,dt) {
  if (!line.regroup) {
    if (line.marchersHurt<=5) line.regroupReady=true;
    if (line.marchersHurt<=5 || !line.regroupReady) return;
    line.regroupReady=false;
    line.regroup=6;
    if (!s.contact.risk) {
      s.notice='Turma tërhiqet për t’u rigrupuar';
      s.noticeTime=2.2;
    }
    for (const a of agents) if (a.side>0) {
      a.lineGoal.z=Math.min(2.65,a.z+4.6);
      a.lineGoal.x=clamp(a.x+(a.x<0?-1:1)*1.44,-7.7,7.7);
    }
  }
  line.regroup=Math.max(0,line.regroup-dt);
  for (const a of agents) {
    if (a.side<0) continue;
    a.retreating=line.regroup>0 && !a.helper && !a.held && !a.paired && !a.hidden &&
      a.visible!==false && !a.receiving && a.supportFor<0 && !a.relocating && !a.careRest;
    if (!a.retreating) continue;
    a.dispersing=true;
    a.surge=0;
    a.closing=a.chanting=false;
  }
}

function followVehicle(t,line,frame) {
  if (t.reserveUnit || t.painted || t.offStreet || t.visible===false || t.recovery>0) return;
  if (t.state!=='parked' || t.water<=0 ||
      frame.hazards.some(h=>h.type==='water' && h.source===t.model)) return;
  if (line.time>0 && !t.guardRun && line.age<wait+retreat) {
    // A late arrival has less time to move. Limit both displacement and
    // acceleration as its remaining travel interval becomes shorter.
    const span=Math.min(10,refillSpan(t),Math.max(0,line.gate.depth+t.homeZ-1));
    const start=Math.max(wait,line.age);
    if (span>.1) t.guardRun={span:span*(1-(start-wait)/retreat),start,progress:0,back:true};
  }
  const run=t.guardRun;
  if (!run) return;
  if (!line.time) {
    t.z=t.homeZ;
    t.guardRun=null;
    return;
  }
  run.back=line.time>retreat;
  const fraction=run.back ? (line.age-run.start)/(wait+retreat-run.start) : line.time/retreat;
  run.progress=smooth(clamp(fraction,0,1));
  t.z=t.homeZ-run.span*run.progress;
}

function freeForLine(a,s,recallPatrols) {
  const c=s?.contact;
  return (a.unit==='fnsh' || recallPatrols) && !a.evac && !a.knockedOut && !a.paired && !a.held && !a.hidden && a.visible!==false &&
    !a.relocating && !a.duel?.action && !a.duel?.reach && !a.duel?.withdraw &&
    a.id!==c?.ownerId && a.id!==c?.attendingId && a.id!==c?.replyId &&
    a.id!==c?.approachId && !c?.responders?.some(r=>r.id===a.id);
}

// Use the same identities, collider, speed and fatigue as ordinary movement.
// An unavailable truck leaves a place to defend at the end of its bay.
export function stepLine(crowd,frame,dt) {
  const line=crowd.line, s=frame.blockers;
  if (!line || !(dt>0)) return;
  if (s?.tour?.contest && !s.tour.walking && !s.duel?.practice) {
    countInjuries(line,crowd.agents);
    retreatMarchers(line,crowd.agents,s,dt);
  }
  if (!line.time) {
    if (!s?.tour?.contest || s.tour.walking || s.duel?.practice) return;
    if (!strained(line,frame.trucks)) {
      line.ready=true;
      line.stagger=0;
      return;
    }
    if (!line.ready || line.officersHurt<=5 && (line.stagger+=dt)<.24) return;
    line.ready=false;
    line.time=total;
    line.stagger=0;
    // Split once by current street position. Preserve the same side
    // through recovery even if one of the escorts has to drop out.
    const group=crowd.agents.filter(a=>a.side<0 && !a.hidden && a.visible!==false);
    group.sort((a,b)=>a.x-b.x || a.id-b.id);
    for (let i=0;i<group.length;i++) group[i].lineLane=i<group.length/2 ? 0 : 1;
    if (!s.contact.risk && line.gate.name) {
      s.notice='FNSH tërhiqet · '+line.gate.name;
      s.noticeTime=2.4;
    }
  }
  line.time=Math.max(0,line.time-dt);
  // Vehicle service alone only recalls its escorts. If the injury count
  // crosses the threshold mid-retreat, patrols join for the remaining time.
  line.recallPatrols=line.time>0 && (line.recallPatrols || line.officersHurt>5);
  line.age=total-line.time;
  for (const t of frame.trucks) followVehicle(t,line,frame);
  let left=0,right=0;
  for (const a of crowd.agents) {
    if (a.side>=0) continue;
    a.fallingBack=line.time>0 && freeForLine(a,s,line.recallPatrols);
    if (!a.fallingBack) continue;
    const lane=a.lineLane;
    const t=frame.trucks[lane];
    const vacant=!t || t.reserveUnit;
    if (vacant && !line.recallPatrols) { a.fallingBack=false; continue; }
    const i=lane ? right++ : left++;
    if (line.time<=retreat && i>0) { a.fallingBack=false; continue; }
    const side=lane ? 1 : -1;
    const target=a.lineGoal;
    const rear=vacant ? frame.focus.z-6 : t.homeZ-Math.min(10,refillSpan(t));
    const depth=vacant || t.offStreet || t.state==='refill' ? rear : Math.min(t.z,t.homeZ);
    target.x=side*(5.48-(i%5)*1.12);
    target.z=clamp((i ? Math.min(depth,frame.focus.z-3.4) : depth)-1.2*Math.floor(i/5),-68.8,-3);
    a.surge=a.stance=0;
    a.closing=false;
  }
}

// Two loose groups can merge around a live call. Pick a few walkers
// from each side of the previous grid, once per call. The slots belong
// to the spot where the call began, so nobody follows Turi around town.
function canJoin(a) {
  const v=a.duel;
  return a.side>0 && !a.helper && !a.hidden && a.visible!==false && !a.held &&
    !a.scattered && !a.paired && !a.dispersing && !a.relocating && !a.touching &&
    !a.injury && !a.receiving && !a.eyeSting && !a.lightStep && !a.divert &&
    a.supportFor<0 && !a.careRest && !v?.action && !v?.fall && !v?.stun &&
    a.state!=='stumble' && a.state!=='recover' && a.stamina>18;
}
function invite(crowd,frame,nearby,clear) {
  const p=frame.player, s=frame.blockers, candidates=[];
  nearby(crowd,p,8,a=>{
    if (!canJoin(a)) return;
    const dx=a.x-p.x, dz=a.z-p.z, distance=dx*dx+dz*dz;
    if (distance<3.6**2 || distance>8**2 || dz<-.5 || !clear(s,a,p)) return;
    candidates.push({a,distance,side:dx<0 ? -1 : 1});
  });
  candidates.sort((a,b)=>a.distance-b.distance || a.a.id-b.a.id);
  let left=0,right=0;
  for (const {a,side} of candidates) {
    const seat=side<0 ? left : right;
    if (seat>=3) continue;
    const goal=a.lineGoal;
    goal.x=p.x+side*(2.6-.94*seat);
    goal.z=p.z+1.1+.73*seat;
    if (Math.abs(goal.x)>5.9 || goal.z>2.75 || !clear(s,a,goal)) continue;
    if (side<0) left++; else right++;
    a.joining=true;
    a.joinAt=frame.time+.06+.11*seat+.022*a.phase;
    crowd.line.party.push(a.id);
  }
}

export function stepGathering(crowd,frame,nearby,clear) {
  const line=crowd.line, s=frame.blockers;
  if (!line) return;
  const call=!!(!line.regroup && s?.session?.calling && frame.action && !frame.guard && !s.contact?.risk &&
    !s.tour?.walking && s.session.near && frame.event!=='disperse' && !s.stagger);
  if (call && !line.assembling && crowd.tick) invite(crowd,frame,nearby,clear);
  line.assembling=call;
  line.joined=0;
  for (const id of line.party) {
    const a=crowd.agents[id];
    if (!a.joining) continue;
    if (!call || !canJoin(a) || !clear(s,a,frame.player)) { a.joining=false; continue; }
    if (frame.time>=a.joinAt && (a.x-frame.player.x)**2+(a.z-frame.player.z)**2<3.6**2)
      line.joined++;
  }
  if (!call) line.party.length=0;
}
