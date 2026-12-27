import { regroupLoad } from './recovery.mjs';

// Temporary withdrawal is a movement state, independent of a district's
// score. Both teams use the same health and resolve scale (0..100) here.
export function regroupState() {
  return {relocating:false, regroupAge:0, regroupRest:0, companion:-1, regroupGoal:{x:0,z:0},
    supportFor:-1, together:0};
}

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const eligible=a=>a && !a.extinguishing && !a.boarding && !a.knockedOut && !a.limping && !a.evac && !a.helper && !a.held && !a.paired && !a.hidden && a.visible!==false;
const ready=a=>eligible(a) && !a.relocating && !a.dispersing && !a.injury && !a.eyeSting &&
  !a.duel?.withdraw && !a.duel?.fall && (a.duel?.health??100)>35;
const square=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;

// A peer can come over and wait with a tired neighbour. Only the scarfed
// volunteers can treat an injury. A single slot on each person prevents
// several walkers from trying to meet the same companion.
const canMeet=a=>eligible(a) && !a.divert && !a.lightStep && !a.scattered && !a.slipping &&
  !a.duel?.action && !a.duel?.stun && !a.duel?.fall && a.slipAge<0 &&
  a.state!=='stumble' && a.state!=='recover' && !a.touching && !a.distress;
const canWait=b=>ready(b) && canMeet(b) && !b.condition?.remaining && !b.careRest &&
  !b.regroupRest && b.stamina>30 && b.resolve>30 && !b.surge;

function part(crowd,a) {
  const b=crowd.agents[a.companion];
  if (b && b.supportFor===a.id) {
    b.supportFor=-1;
    b.together=0;
  }
  a.companion=-1;
  a.together=0;
}

function meet(a,b,dt) {
  const dx=a.x-b.x, dz=a.z-b.z;
  const distance=Math.hypot(dx,dz);
  const walk=.5*Math.max(0,1-1.02/Math.max(.01,distance));
  b.supportFor=a.id;
  b.helpingGoal.x=b.x+dx*walk;
  b.helpingGoal.z=b.z+dz*walk;
  b.assistYaw=Math.atan2(-dx,-dz);
  a.assistYaw=Math.atan2(dx,dz);
  a.together=b.together=distance<1.46 ? Math.min(1,a.together+dt) : 0;
}

// Sample the preceding tick's grid before rebuilding it. Prefer a cluster
// of allies with a clear path, then commit to one neighbour to avoid jitter.
function findCompanion(crowd,a,s,visit,clear) {
  let best=Infinity;
  visit(crowd,a,8,b=>{
    if (b.side!==a.side || (a.side>0 ? b.supportFor!==-1 || !canWait(b) : !ready(b))) return;
    const d=square(a,b);
    if (d>64 || !clear(s,a,b)) return;
    const score=d-Math.min(4,b.neighbours)*1.5;
    if (score<best || score===best && b.id<a.companion) {
      best=score;
      a.companion=b.id;
    }
  });
}

export function stepRegroup(crowd,frame,dt,visit,clear) {
  const s=frame.blockers;
  for (const a of crowd.agents) {
    const v=a.duel;
    if (!v) continue;
    a.regroupRest=Math.max(0,a.regroupRest-dt);
    if (!a.relocating) {
      // Ordinary tiredness and a stumble already have their own animations.
      // The existing officer retreat remains in charge until the return.
      const depleted=v.health<=35 || a.resolve<=20 || a.condition?.load>=regroupLoad ||
        a.condition?.remaining>0 && (v.health<55 || a.stamina<14);
      if (!eligible(a) || a.regroupRest || v.withdraw || v.rejoin || !depleted) continue;
      a.relocating=true;
      a.regroupAge=0;
      a.companion=-1;
      a.challenge=a.closing=a.chanting=false;
      a.surge=a.shield=v.guard=v.reach=0;
      a.regroupGoal.x=a.x;
      a.regroupGoal.z=clamp(a.z+a.side*3.4,-69.4,2.65);
    }
    if (v.withdraw || a.held || a.paired) {
      a.relocating=false;
      part(crowd,a);
      continue;
    }
    a.dispersing=true;
    a.surge=0;
    const civilian=a.side>0;
    const local=!!s?.session?.field && canMeet(a) && a.assigned<0 && !a.careRest;
    if (civilian && !local) part(crowd,a);
    if (v.fall || v.stun || a.slipAge>=0) continue;
    a.regroupAge+=dt;
    if (a.regroupAge<1.25) continue;
    let b=crowd.agents[a.companion];
    if (!ready(b) || civilian && (b.supportFor!==a.id || !canWait(b)) ||
        square(a,b)>81 || !clear(s,a,b)) {
      part(crowd,a);
      if ((!civilian || local) && (crowd.tick+a.id)%8===0) findCompanion(crowd,a,s,visit,clear);
      b=crowd.agents[a.companion];
    }
    if (b) {
      if (civilian) meet(a,b,dt);
      const dx=a.x-b.x, dz=a.z-b.z;
      const distance=Math.max(.01,Math.hypot(dx,dz));
      a.regroupGoal.x=clamp(b.x+dx/distance,-8.2,8.2);
      const z=clamp(b.z+dz/distance,-69.4,2.65);
      // A fit officer can return to the front while a colleague rests.
      // Keep that colleague at the rear until the recovery clock ends.
      a.regroupGoal.z=civilian ? z : Math.min(a.regroupGoal.z,a.z,z);
    }
    // Get back to the group sooner with help. There is also a bounded
    // solo recovery when nobody can reach this part of the street.
    const close=b && (civilian ? a.together>=.65 : square(a,b)<2.1**2);
    if (a.regroupAge<(close ? 3.3 : 7)) continue;
    a.relocating=false;
    if (close && civilian) {
      b.careRest=.82;
      a.careRest=1.15;
    }
    part(crowd,a);
    a.regroupRest=3;
    a.resolve=Math.max(52,a.resolve);
    a.morale=Math.max(48,a.morale);
    a.stamina=Math.max(45,a.stamina);
    v.health=Math.max(close?62:48,v.health);
    a.dispersing=!!(a.scattered || a.held || frame.event==='disperse');
  }
}
