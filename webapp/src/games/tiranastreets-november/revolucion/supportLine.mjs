// A district keeps its own formation. All destinations stay in its authored
// play lane. The nearest civic approach supplies a direction and a name,
// never a path across a building or a teleport to another gathering.
import {districts,toLocal,toWorld} from './cityWalk.mjs';
import {routeFor} from './route.mjs';
import {vanBayFor} from './parkedVan.mjs';
import {rallyVan, stepWithdrawal, withdrawToVan} from './vanWithdrawal.mjs';
import {refillSpan} from './waterCycle.mjs';

const approaches = [
  ['Kryeministria',routeFor(4)],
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
    officersHurt:0, officersOnFoot:0, marchersHurt:0, departed:false, notice:'', regroup:0, regroupReady:true, recallPatrols:false,
    advance:0, dispersed:false, joined:0, assembling:false, party:/** @type {number[]} */ ([])};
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
    if (!t.energy || t.recovery>0) return true;
    if (t.energy<=2 || t.flareContacts?.length>=4) loss++;
  }
  return loss>=2;
}

// Count identities, not projectiles, and keep each side's threshold
// independent. The two movements may overlap but never reset each other.
function injured(a) {
  return a.knockedOut || a.limping || a.injury>0 || a.duel?.health<=48 || a.condition?.load>=.24 ||
    a.duel?.withdraw>0 && a.duel.flareCue>0;
}

function countInjuries(line,agents,s) {
  line.marchersHurt=line.officersHurt=line.officersOnFoot=0;
  for (const a of agents) {
    // Boarded patients are absent from the grid but still count as losses.
    if (a.side<0 && a.withdrawn) {
      if (!a.retiring) line.officersHurt++;
      continue;
    }
    if (a.hidden || a.visible===false || a.held || a.helper) continue;
    // A temporary escort or medical assignment can have kept a disarmed
    // officer in place when they first lost the shield.
    if (a.shieldLost && !a.retiring && s.session?.config?.career && freeForLine(a,s,true)) withdrawToVan(s,a);
    if (injured(a)) {
      if (a.side<0) line.officersHurt++;
      else line.marchersHurt++;
    } else if (a.side<0 && !a.mounted && !a.inTransit) line.officersOnFoot++;
  }
}

export const regroupDuration=6;
function retreatMarchers(line,agents,s,dt) {
  const outmatched=line.marchersHurt>5 || line.advance<0;
  // Don't spend the remaining regroup timer walking away when the
  // opposing line has yielded. Injured crowds still get their respite.
  if (line.regroup && line.advance>0 && !outmatched) {
    line.regroup=0;
    line.regroupReady=true;
    for (const a of agents) if (a.side>0) a.retreating=false;
    return;
  }
  if (!line.regroup) {
    if (!outmatched) line.regroupReady=true;
    if (!outmatched || !line.regroupReady) return;
    line.regroupReady=false;
    line.regroup=regroupDuration;
    if (!s.contact.risk) {
      s.notice='Turma tërhiqet për t’u rigrupuar';
      s.noticeTime=2.2;
    }
    for (const a of agents) if (a.side>0) {
      a.lineGoal.z=Math.min(2.65,a.z+(line.advance<0 ? 7 : 4.6));
      a.lineGoal.x=clamp(a.x+(a.x<0?-1:1)*(line.advance<0 ? 3.5 : 1.44),-7.7,7.7);
    }
  }
  line.regroup=Math.max(0,line.regroup-dt);
  for (const a of agents) {
    if (a.side<0) continue;
    a.retreating=line.regroup>0 && !a.helper && !a.pole && !a.held && !a.paired && !a.hidden &&
      a.visible!==false && !a.receiving && a.supportFor<0 && !a.relocating && !a.careRest;
    if (!a.retreating) continue;
    a.dispersing=true;
    a.surge=0;
    a.closing=a.chanting=false;
  }
}

// The advancing side faces +Z. Keep the rear of each mobile tank
// ahead of the standing rank, including during a moving deployment.
// Bay attendants, escorts and responders must not pull their own truck.
function rankDepth(agents,frame,gap) {
  const centre=frame.focus.z-(frame.ground || 0)-(gap || 2);
  let count=0,near=-Infinity,second=-Infinity;
  for (const a of agents) {
    if (a.side>0) break;
    if (a.unit!=='fnsh' || a.fleetSlot>=0 || a.bayIndex>=0 || a.hidden || a.visible===false ||
        a.extinguishing || a.boarding || a.knockedOut || a.limping || a.evac || a.fallingBack || a.held || a.paired || a.responding ||
        a.relocating || a.rush || a.duel?.withdraw || a.duel?.fall) continue;
    if (a.z>=near) { second=near; near=a.z; }
    else second=Math.max(second,a.z);
    count++;
  }
  // Follow the front row, independent of the number of rows behind it.
  // Ignore one lone runner when there are enough officers to do so.
  const rank=count>2 ? second : count ? near : centre;
  return Math.min(centre,rank)+(gap ? gap-1.2 : .8);
}

function alignVehicle(t,frame,goal,dt) {
  if (t.fire || t.rescueJet || !t.energy || t.fixedPost || t.reserveUnit || t.painted || t.visible===false || Math.abs(t.x)<7) return;
  if (!t.formation) {
    // Keep the original turnaround at a building or a parked reserve.
    // Open verges can extend as far as the end of the gathering.
    const reserve=frame.trucks.find(r=>r.reserveUnit && r.x*t.x>0);
    const rear=Math.max(-(t.laneEnd ?? 68),reserve ? reserve.z+8.5 : -68);
    t.formation={front:t.homeZ,rear,goal:t.homeZ,speed:0,holding:false};
  }
  const f=t.formation;
  if (t.stagingGoal!=null) goal=t.stagingGoal;
  f.goal=goal;
  if (f.holding) {
    if (goal<f.rear+.5) return;
    // Turi may have walked into the empty bay. A neighbouring gathering
    // receives that same street position as its visitor camera instead.
    const visitor=frame.blockers ? frame.player : frame.camera;
    if (visitor && Math.abs(visitor.x-t.x)<2.5 && Math.abs(visitor.z-t.z)<4.3) return;
    f.holding=t.offStreet=false;
    t.state='parked';
  }
  if (t.offStreet || t.guardRun || t.state!=='parked' && t.state!=='returning' && t.state!=='refill' ||
      frame.hazards.some(h=>h.type==='water' && h.source===t.model)) {
    f.speed=0;
    return;
  }
  // A lane that ends at a wall cannot serve a line that has passed it.
  // Wait at that same off-street stop until the line comes back into reach.
  if (goal<f.rear-2.4 && t.z<=f.rear+.01 && t.state==='parked') {
    f.holding=t.offStreet=true;
    t.state='offline';
    f.speed=0;
    return;
  }
  // homeZ is the moving return point. Refill and service continue on
  // their usual clocks, recomputing the return from the latest position.
  // Leave the initial bay only after the group has moved beyond the
  // ordinary shuffle of a stationary gathering. Small adjustments here
  // would continually redirect the visitors walking beside the cab.
  const staged=t.homeZ===f.front && goal>=f.front-1.05;
  const gap=staged ? 0 : clamp(f.goal,f.rear,f.front)-t.homeZ;
  const speed=clamp(gap*3,-3,2.4);
  f.speed+=clamp(speed-f.speed,-6*dt,6*dt);
  const delta=clamp(f.speed*dt,Math.min(0,gap),Math.max(0,gap));
  t.homeZ+=delta;
  if (t.state==='parked') t.z=t.homeZ;
  else if (t.state==='refill') t.z=t.homeZ-refillSpan(t);
}

function followVehicle(t,line,frame,dt) {
  if (t.fire || t.rescueJet || !t.energy || t.fixedPost || t.reserveUnit || t.painted || t.offStreet || t.visible===false || t.recovery>0) return;
  if (t.state!=='parked' || t.water<=0 ||
      frame.hazards.some(h=>h.type==='water' && h.source===t.model)) return;
  if (line.time>retreat && !t.guardRun) {
    // A late arrival has less time to move. Limit both displacement and
    // acceleration as its remaining travel interval becomes shorter.
    const start=Math.max(wait,line.age);
    const duration=Math.min(retreat,total-retreat-start);
    // Keep the boarding strip clear while officers fall back to a van.
    const van=frame.blockers?.duel?.van;
    const bay=van?.withdrawal && vanBayFor(van.district);
    const clearance=bay && Math.sign(t.x)===Math.sign(bay.x) && bay.z<t.homeZ ?
      Math.max(0,t.homeZ-bay.z-4.75) : Infinity;
    const span=Math.min(clearance,2*duration,refillSpan(t),Math.max(0,line.gate.depth+t.homeZ-1));
    t.guardRun={span,start,progress:0,back:true};
  }
  const run=t.guardRun;
  if (!run) return;
  if (!line.time) {
    // The line may have moved well beyond the original staging point.
    // Resume from the actual end of the return, without snapping forward.
    t.homeZ=t.z;
    t.guardRun=null;
    return;
  }
  run.back=line.time>retreat;
  const duration=Math.min(retreat,total-retreat-run.start);
  const fraction=run.back ? (line.age-run.start)/duration : line.time/retreat;
  run.progress=smooth(clamp(fraction,0,1));
  let z=t.homeZ-run.span*run.progress;
  if (!run.back && t.formation) z=Math.min(z,Math.max(t.formation.rear,t.formation.goal));
  // The last runners may be recalled mid-manoeuvre. Keep the kerb
  // accessible despite the taper at the end of the truck in keepInLane.
  const door=line.retirements?.[0]?.stop;
  if (door && door.x*t.x>0 && door.z<t.homeZ) z=Math.max(z,Math.min(t.homeZ,door.z+6.5));
  t.z+=clamp(z-t.z,-3*dt,3*dt);
}

function freeForLine(a,s,recallPatrols) {
  const c=s?.contact;
  return (a.unit==='fnsh' || recallPatrols) && !a.rescue && !a.extinguishing && !a.boarding && !a.evac && !a.knockedOut && !a.limping && !a.paired && !a.held && !a.hidden && a.visible!==false &&
    !a.relocating && !a.duel?.action && !a.duel?.reach && !a.duel?.withdraw &&
    a.id!==c?.ownerId && a.id!==c?.attendingId && a.id!==c?.replyId &&
    a.id!==c?.approachId && !c?.responders?.some(r=>r.id===a.id);
}

// Use the same identities, collider, speed and fatigue as ordinary movement.
// An unavailable truck leaves a place to defend at the end of its bay.
export function stepLine(crowd,frame,dt) {
  const line=crowd.line, s=frame.blockers;
  if (!line || !(dt>0)) return;
  stepWithdrawal(crowd,frame,dt);
  const goal=rankDepth(crowd.agents,frame,crowd.rankGap);
  for (const t of frame.trucks) alignVehicle(t,frame,goal,dt);
  const zone=s?.session?.config?.career && s.tour?.contest?.zones[s.tour.district];
  const broken=zone?.owner==='marchers';
  if (s?.tour?.contest && !s.tour.walking && !s.duel?.practice) {
    countInjuries(line,crowd.agents,s);
    // A larger contingent still forms a cordon at the institution. When
    // only a few healthy officers remain, bring them back to their own van.
    if (zone && line.officersHurt>5 && line.officersOnFoot>0 && line.officersOnFoot<=4) {
      for (const a of crowd.agents) {
        if (a.side>0) break;
        if (!a.retiring && !injured(a) && freeForLine(a,s,true)) withdrawToVan(s,a);
      }
    }
    // Read the existing district contest. Wait for a sustained lead and
    // let it recede before turning the formation back to its normal posts.
    if (zone) {
      if (zone.lead>=.35 || line.recallPatrols || line.officersHurt>5) line.advance=1;
      else if (zone.lead<=-.35 || line.marchersHurt>5) line.advance=-1;
      else if (Math.abs(zone.lead)<.18) line.advance=0;
    }
    retreatMarchers(line,crowd.agents,s,dt);
  }
  if (!line.time) {
    if (!s?.tour?.contest || s.tour.walking || s.duel?.practice) return;
    if (!strained(line,frame.trucks) && line.advance<=0) {
      line.ready=true;
      line.stagger=0;
      return;
    }
    if (!broken && (!line.ready || line.officersHurt<=5 && (line.stagger+=dt)<.24)) return;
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
  // In open Career the detail that lost the street remains at its
  // fallback post. A vehicle service stop alone never retires the line.
  line.time=Math.max(line.departed ? retreat+1 : 0,line.time-dt);
  // Vehicle service alone only recalls its escorts. If the injury count
  // crosses the threshold mid-retreat, patrols join for the remaining time.
  if (line.time>0 && !line.recallPatrols && (broken || line.officersHurt>5) && s?.duel?.van) {
    if (!line.retirements?.length) rallyVan(line,s.duel.van);
  }
  line.recallPatrols=line.time>0 && (line.recallPatrols || broken || line.officersHurt>5);
  line.age=total-line.time;
  for (const t of frame.trucks) followVehicle(t,line,frame,dt);
  let left=0,right=0;
  for (const a of crowd.agents) {
    if (a.side>=0) continue;
    a.fallingBack=a.retiring && a.shuttlePath || line.time>0 && freeForLine(a,s,line.recallPatrols);
    if (!a.fallingBack) continue;
    if (a.shuttlePath) {
      a.surge=a.stance=0;
      a.closing=false;
      continue;
    }
    const lane=a.lineLane;
    const t=frame.trucks[lane];
    const vacant=!t || t.reserveUnit;
    if (vacant && !line.recallPatrols) { a.fallingBack=false; continue; }
    const i=lane ? right++ : left++;
    if (line.time<=retreat && i>0) { a.fallingBack=false; continue; }
    const side=lane ? 1 : -1;
    const target=a.lineGoal;
    if (t?.fixedPost) {
      // The corner has room for three short rows between the rail and
      // the fixed cab. Keep returning officers out of the crossing.
      target.x=side*(6.25-(i%7)*.95);
      target.z=t.career ? t.z-4.65-1.18*Math.floor(i/7) : -48.9+1.18*Math.floor(i/7);
      a.surge=a.stance=0;
      a.closing=false;
      continue;
    }
    const rear=vacant ? frame.focus.z-6 : t.homeZ-Math.min(10,refillSpan(t));
    const depth=vacant || t.offStreet || t.state==='refill' ? rear : Math.min(t.z,t.homeZ);
    target.x=side*(5.48-(i%5)*1.12);
    target.z=clamp((t?.career ? depth-4.55 : i ? Math.min(depth,frame.focus.z-3.4) : depth)-1.2*Math.floor(i/5),-68.8,-3);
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
