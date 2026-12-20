// Short, non-graphic recovery in Free Protest. All parties remain indexed
// by the crowd. There are no temporary actors or timers outside its clock.
const duration=6.4;
const release=.74;
// Stay one body width apart. The pull itself adds a lead along the lane,
// so keep the resting depth small enough for the rig's actual arm span.
const spacing=.78;
const distance2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;

export function rescueState() {
  return {knockedOut:0, evac:/** @type {{patient:number,wing:number,grip:number}|null} */(null),
    crew:/** @type {number[]} */([]), rescueZ:0, retreating:false};
}

export function knockDown(s,a) {
  if (s.session?.mode!=='free' || !a || a.faction!=='police' || a.paired || a.held ||
      a.hidden || a.visible===false || a.knockedOut || a.duel.rejoin || a.immune) return;
  const v=a.duel;
  a.knockedOut=duration;
  a.rescueZ=Math.max(-69,a.z-4.6);
  a.surge=a.stance=a.shield=a.vx=a.vz=0;
  a.responding=a.closing=a.relocating=a.fallingBack=false;
  v.guard=v.reach=v.yieldTime=v.withdraw=0;
  v.fall=1.3;
  v.immunity=duration+1;
  v.balance=a.balance=72;
  if (a.condition) Object.assign(a.condition,{kind:'dazed',source:'stone',remaining:duration,load:1});
  s.notice='Oficer i rrëzuar';
  s.noticeTime=1.4;
}

function free(a,s) {
  const c=s.contact,v=a.duel;
  return a.side<0 && v && !a.knockedOut && !a.held && !a.paired && !a.hidden && a.visible!==false &&
    !a.injury && !a.eyeSting && !a.slipping && !a.relocating && !a.divert && !a.lightStep &&
    !v.withdraw && !v.rejoin && !v.action && !v.stun && !v.fall && !v.reaction && !v.reach &&
    v.health>35 && a.stamina>18 && a.state!=='stumble' && a.state!=='recover' &&
    c.ownerId!==a.id && c.approachId!==a.id && c.attendingId!==a.id && c.replyId!==a.id &&
    !c.responders?.some(r=>r.id===a.id);
}

function releaseCrew(p,agents) {
  for (const id of p.crew) {
    const a=agents[id];
    if (a.evac?.patient===p.id) a.evac=null;
  }
  p.crew.length=0;
}

// Choose the least travel to the two shoulder positions. Do not reserve
// a lone officer. Both must still be able to see and reach the patient.
function recruit(crowd,p,s,nearby,clear) {
  const choices=[];
  nearby(crowd,p,6,a=>{
    if (!a.evac && free(a,s) && distance2(a,p)<=36 && clear(s,a,p)) choices.push(a);
  });
  let left,right,cost=Infinity;
  for (const a of choices) for (const b of choices) {
    if (a===b) continue;
    const d=(a.x-p.x+spacing)**2+(b.x-p.x-spacing)**2+(a.z-p.z)**2+(b.z-p.z)**2;
    if (d<cost) { cost=d; left=a; right=b; }
  }
  if (!left || !right) return;
  for (const a of [left,right]) {
    a.evac={patient:p.id,wing:a===left?-1:1,grip:0};
    a.surge=a.stance=a.shield=a.duel.guard=0;
    a.fallingBack=a.responding=a.closing=false;
    p.crew.push(a.id);
  }
}

export function stepRescue(crowd,frame,dt,nearby,clear) {
  const s=frame.blockers;
  if (!s?.session?.field || !(dt>0)) return;
  for (const p of crowd.agents) {
    if (p.side>0) break;
    if (!p.knockedOut) continue;
    const v=p.duel;
    p.knockedOut=Math.max(0,p.knockedOut-dt);
    // Pause the existing planted fall clip at its lowest pose. Its last
    // 0.74 seconds remain available for standing up, even with no helpers.
    v.fall=Math.min(p.knockedOut,Math.max(.82,v.fall));
    p.lineGoal.x=p.x;
    p.lineGoal.z=p.z;
    if (p.knockedOut<=release) {
      releaseCrew(p,crowd.agents);
      if (!p.knockedOut) {
        v.rejoin=2.4;
        v.balance=p.balance=72;
        p.regroupRest=1.6;
      }
      continue;
    }
    if (p.crew.some(id=>{
      const a=crowd.agents[id];
      return !free(a,s) || a.evac?.patient!==p.id || !clear(s,p,a) || distance2(p,a)>49;
    })) releaseCrew(p,crowd.agents);
    if (!p.crew.length && p.knockedOut>2 && (crowd.tick+p.id)%8===0) recruit(crowd,p,s,nearby,clear);
    if (!p.crew.length) continue;
    let both=true;
    for (const id of p.crew) {
      const a=crowd.agents[id], g=a.lineGoal;
      g.x=p.x+spacing*a.evac.wing;
      g.z=p.z-.055;
      const near=distance2(a,g)<.47**2 && distance2(a,p)<1.2**2 && p.knockedOut<duration-.32;
      a.evac.grip=Math.max(0,Math.min(1,a.evac.grip+(near?1:-1)*dt*4));
      if (!near || a.evac.grip<1) both=false;
    }
    // Each of the three proposed steps will still run through limitStep,
    // separation and lane constraints. Losing contact stops the movement.
    if (both && p.z>p.rescueZ && p.knockedOut>1) {
      p.lineGoal.z=p.rescueZ;
      for (const id of p.crew) crowd.agents[id].lineGoal.z-=.31;
    }
  }
}

export function rescueVelocity(a,frame,dt) {
  const p=a.evac && frame.blockers.session.crowd.agents[a.evac.patient];
  const x=a.lineGoal.x-a.x,z=a.lineGoal.z-a.z;
  const speed=Math.min(5,(p?3.65:1.22)/Math.max(.01,Math.hypot(x,z)));
  const mix=1-Math.exp(-12*dt);
  a.vx+=(x*speed-a.vx)*mix;
  a.vz+=(z*speed-a.vz)*mix;
  if (!p && !z) a.vx=a.vz=0;
  if (p) {
    const turn=Math.atan2(a.x-p.x,a.z-p.z)-a.yaw;
    a.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*mix;
  }
}
