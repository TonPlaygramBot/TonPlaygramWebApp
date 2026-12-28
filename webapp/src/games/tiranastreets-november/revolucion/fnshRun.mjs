import { recognized } from './marchIdentity.mjs';
import { unavailableOfficer } from './evacuation.mjs';

const advanceTime=2.65, returnBy=6;
// Local to one Free Protest gathering. Keep actor IDs in the clock, never
// references to the player or a moving target. Returning uses the real post.
/** @typedef {{role:'run'|'yield'|'return', x:number, z:number, delay:number, speed:number}} RunStep */
export function runClock() {
  return {age:0, count:0, next:24, rest:0, incident:-10, reactive:false,
    members:/** @type {number[]} */([])};
}

function available(a,s) {
  const d=a.duel, c=s.contact;
  if (!d || a.hidden || a.visible===false || a.custodyPose || a.paired || a.held ||
      a.helper || a.aiding || a.receiving || a.careRest || a.supportFor>=0 ||
      a.joining || a.relocating || a.retreating || a.scattered || a.dispersing || a.divert ||
      a.injury || a.eyeSting || a.slipping || a.distress || a.lightStep || a.starBreak ||
      a.stamina<22 || a.balance<22 || a.state==='stumble' || a.state==='recover' ||
      d.health<=0 || d.withdraw || d.rejoin || d.stun || d.fall || d.reach || d.reaction ||
      d.action || d.yieldTime || d.painted || d.brain?.ward?.active ||
      a.id===s.duel.partner || a.id===c.marcherId) return false;
  if (a.side>0) return true;
  return a.unit==='fnsh' && !a.extinguishing && !unavailableOfficer(a) && !a.fallingBack &&
    a.id!==c.ownerId && a.id!==c.replyId && a.id!==c.approachId && a.id!==c.attendingId &&
    !c.responders.some(r=>r.id===a.id) &&
    !(s.duel.light?.emitterId===a.id && s.duel.light.phase==='signal');
}

// Read confirmed individual incidents from the contact system. A marcher
// can also be the author of a resolved hit during a group action.
function attacked(crowd,s,time,dt) {
  const clock=crowd.run, incident=s.contact.incidentAt;
  if (incident>clock.incident && time>=incident && time-incident<=dt+.001) {
    clock.incident=incident;
    return true;
  }
  if (crowd.metrics.pushedId>=0) return true;
  for (const e of s.duel.effects) {
    if (e.age<0 || e.age>dt+.001 || e.author<0 || e.kind==='bloom' ||
        (e.result!=='hit' && e.result!=='blocked')) continue;
    if (crowd.agents[e.author]?.side>0 && crowd.agents[e.target]?.side<0) return true;
  }
  return false;
}

function start(crowd,frame,reactive,clear) {
  const clock=crowd.run, s=frame.blockers;
  const candidates=crowd.agents.filter(a=>available(a,s) && !a.touching);
  const walkers=candidates.filter(a=>a.side>0);
  const officers=candidates.filter(a=>a.side<0);
  if (walkers.length<2 || officers.length<2) return false;
  // Prefer front-row FNSH actors from the existing roster. Call a bay
  // attendant only if the free part of the line cannot make up the group.
  officers.sort((a,b)=>Number(a.fleetSlot>=0)-Number(b.fleetSlot>=0) || b.z-a.z || a.id-b.id);
  // Select a witnessed offender before a closer bystander. Do not
  // redirect the player camera or manufacture an arrest without contact.
  const city=!!s.session.config?.career;
  const incidents=new Set();
  if (city && reactive) for (const e of s.duel.effects) {
    if (e.age>=0 && e.age<.9 && e.author>=0 && e.kind!=='bloom' &&
        (e.result==='hit' || e.result==='blocked') && crowd.agents[e.target]?.side<0)
      incidents.add(e.author);
  }
  const runners=[], seen=new Set();
  const limit=Math.ceil(crowd.agents.length/25)+(reactive ? 3 : 1);
  for (const a of officers) {
    let choice, best=Infinity;
    for (const p of walkers) {
      const dz=p.z-a.z, dx=p.x-a.x;
      if (dz<1.35 || dz>(city ? 13 : 10) || Math.abs(dx)>Math.min(4,dz) || seen.has(p.id)) continue;
      const score=dz+Math.abs(dx)*1.35-(incidents.has(p.id)?40:recognized(s,p)?20:0);
      if (score<best && clear(s,a,p)) { choice=p; best=score; }
    }
    if (!choice) continue;
    seen.add(choice.id);
    runners.push({a,choice});
    if (runners.length>=limit) break;
  }
  if (runners.length<2) return false;
  clock.age=0;
  clock.count++;
  clock.reactive=reactive;
  for (const {a,choice} of runners) {
    a.rush={role:'run', x:choice.x, z:Math.min(2.75,choice.z+.14),
      delay:clock.members.length*.037, speed:(reactive ? 5.55 : 4.25)+.055*a.phase};
    clock.members.push(a.id);
  }
  // The nearest part of the gathering breaks away. Different reaction
  // times leave room for ordinary body contact. Never create a pair here.
  for (const p of walkers) {
    let nearest, best=3.8**2;
    for (const {choice} of runners) {
      const d=(p.x-choice.x)**2+(p.z-choice.z)**2;
      if (d<best) { nearest=choice; best=d; }
    }
    if (!nearest || !clear(s,p,nearest)) continue;
    // Some of the front row hesitate and take only a half-step back.
    // Their own body, balance and contact clocks still decide the outcome.
    if (seen.has(p.id) && (city ? incidents.has(p.id) : p===runners[0].choice || p.id%3===0)) {
      p.rush={role:'yield',x:p.x,z:Math.min(2.75,p.z+.48),delay:.18,speed:.76};
      clock.members.push(p.id);
      continue;
    }
    const side=Math.sign(p.x-nearest.x) || (p.id%2 ? 1 : -1);
    p.rush={role:'yield',x:Math.max(-8,Math.min(8,p.x+side*(1+.15*p.phase))),
      z:Math.min(2.75,p.z+(reactive ? 4.6 : 3.2)),delay:.18+.06*p.phase+.09*Math.sqrt(best),
      speed:(reactive ? 4.35 : 3.65)+.06*p.phase};
    clock.members.push(p.id);
  }
  return true;
}

export function stepRun(crowd,frame,dt,clear) {
  const clock=crowd.run, s=frame.blockers;
  if (!clock || !(dt>0) || s?.paused) return;
  const view=s?.session?.camera?.kind;
  const active=s?.session?.mode==='free' && s.tour?.contest && !s.tour.walking && !s.outcome &&
    !s.tour.contest.zones[s.tour.district].owner && !s.duel.practice &&
    view!=='spectator' && view!=='overview' && !s.contact.surrenderTime &&
    frame.event!=='calm' && frame.event!=='disperse' && !crowd.line.time && !crowd.line.regroup &&
    crowd.rhythm.phase==='steady';
  const ids=clock.members;
  if (active && !ids.length) {
    clock.rest=Math.max(0,clock.rest-dt);
    clock.next=Math.max(0,clock.next-dt);
    if (clock.rest) return;
    const reactive=attacked(crowd,s,frame.time,dt);
    if (!reactive && clock.next) return;
    if (!start(crowd,frame,reactive,clear)) clock.next=Math.max(.75,clock.next);
    return;
  }
  if (!ids.length) return;
  clock.age+=dt;
  // An attack during the initial approach increases the pace once. It
  // cannot extend the run, restart the warning or reverse a return.
  if (active && !clock.reactive && clock.age<advanceTime && attacked(crowd,s,frame.time,dt)) {
    clock.reactive=true;
    for (const id of ids) {
      const plan=crowd.agents[id].rush;
      if (plan.role==='run') plan.speed+=1.3;
    }
  }
  let runners=0;
  for (let i=ids.length-1;i>=0;i--) {
    const a=crowd.agents[ids[i]], plan=a.rush;
    if (active && available(a,s)) {
      plan.delay=Math.max(0,plan.delay-dt);
      if (clock.age>=advanceTime && a.side<0) plan.role='return';
      if (plan.role==='return') {
        plan.speed=3.45;
        if (clock.age<returnBy && (a.x-a.goal.x)**2+(a.z-a.goal.z)**2>.7**2) continue;
      } else if (clock.age<advanceTime) {
        if (a.side<0) runners++;
        continue;
      }
    }
    a.rush=undefined;
    ids.splice(i,1);
  }
  if (!runners && clock.age<advanceTime) {
    for (const id of ids) crowd.agents[id].rush=undefined;
    ids.length=0;
  }
  if (!ids.length) {
    clock.rest=7;
    clock.next=18+clock.count%4*1.5;
  }
}
