import { stepLanding } from './castTiming.mjs';

// Free Protest has a finite pool of detailed rigs. Keep stride, attention
// and the short transition out of an encounter with the simulation actor.
const ramp = value => {
  const t = Math.max(0, Math.min(1,value));
  return t*t*(3-2*t);
};
const damp = (v,target,dt) => {
  const next = v+(target-v)*(1-Math.exp(-13*dt));
  return next < .001 && !target ? 0 : next;
};

export function officerMotion(id,x,z) {
  const offset = (id*.618034+.17)%1;
  return {
    x,z, yaw:Math.PI, cycle:offset, stride:0, limpDistance:0, sprint:0, landing:0, lastStride:0, lastRun:0, pivot:0, lateral:0, brace:0,
    role:'watch', age:0, weight:0, facing:0, tracking:false, unwind:0, settle:0, offset, rest:.47+.22*offset
  };
}

function participant(a,c) {
  return a.id===c?.ownerId && c.risk>0 || a.id===c?.attendingId && c.marcherRisk>0;
}

// Ease back into ordinary walking after the two actors separate. Existing
// priority movement, retreat, and an active pair always own their own speed.
export function returnStride(a,c) {
  const m=a.motion;
  if (m?.role!=='release' || a.dispersing || a.relocating || a.returning || a.surge ||
      a.divert || a.paired || a.duel?.withdraw || a.duel?.reach || a.duel?.yieldTime ||
      c?.approachId===a.id || participant(a,c)) return 1;
  return 1-.48*m.unwind;
}

export function stepOfficerMotion(a,c,dt,player) {
  const m=a.motion;
  if (!m || !(dt>0)) return;
  const dx=a.x-m.x, dz=a.z-m.z, turn=a.yaw-m.yaw, dist=Math.hypot(dx,dz);
  m.x=a.x;
  m.z=a.z;
  m.yaw=a.yaw;
  const v=a.duel;
  const grounded = !(a.state==='stumble' || a.state==='recover' || v?.fall || a.slipAge>=0);
  const interrupted = !grounded || v?.stun || v?.reaction || a.held;
  const busy = interrupted || v?.action;
  const pair=!busy && participant(a,c);
  // A district reset or collision correction must not manufacture a sprint.
  const rebase=a.hidden || dist>dt*7+.035;
  stepLanding(m,m.sprint,!rebase && !grounded,dt);
  if (rebase) m.sprint=m.stride=m.lateral=m.pivot=m.settle=0;
  const moving=grounded && !rebase && dist>.00001;
  if (!a.limping) m.limpDistance=0;
  else if (moving && (a.supportGrip || a.boarding || (a.routeAge && !a.crew?.length))) m.limpDistance+=dist;
  const speed=moving ? Math.min(dist/dt,Math.hypot(a.vx,a.vz)+.3) : 0;
  const sin=Math.sin(a.yaw), cos=Math.cos(a.yaw);
  const side=moving ? (dx*cos-dz*sin)/dist : 0;
  const reverse=moving && (dx*sin+dz*cos)>.5*dist;
  const run=!reverse && !pair && !busy && !a.injury && !a.eyeSting ?
    ramp((speed-1.65-.2*m.offset)/1.05)*(1-.55*Math.abs(side)) : 0;
  const stride=ramp(speed/1.1);
  const braced=busy || pair || v?.withdraw || a.dispersing ? 0 :
    Math.min(1,Math.max(a.stance||0,v?.guard||0,a.shield||0))*(1-.82*run);
  const role=interrupted ? 'recover' : busy ? 'busy' : pair ? 'contact' :
    m.role==='contact' || m.role==='release' && m.age+dt<m.rest ? 'release' :
    braced>.38 ? 'brace' : run>.4 ? 'run' : speed>.14 ? 'walk' : 'watch';
  if (role!==m.role) {
    if (m.role==='recover' && !pair && !busy) m.settle=1;
    m.age=0;
    m.role=role;
  } else m.age+=dt;
  // A validated player encounter used to raise a hand toward the
  // generic crowd heading, even while the participant stepped sideways.
  // Store only the visible turn, leaving movement and colliders alone.
  if (pair && c.ownerId===a.id && player && Math.hypot(a.x-player.x,a.z-player.z)>.01) {
    const desired=Math.atan2(a.x-player.x,a.z-player.z);
    const start=m.tracking ? m.facing : a.yaw;
    const diff=desired-start;
    m.facing=start+Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-14*dt));
    m.tracking=true;
  } else if (role!=='release') m.tracking=false;
  if (pair) {
    m.weight=Math.min(1,.65*Math.min(1,(a.id===c.ownerId ? c.risk : c.marcherRisk)*4)+.35*(v?.reach||0));
  } else if (role!=='release') m.weight=0;
  m.unwind=role==='release' ? m.weight*(1-ramp(m.age/m.rest)) : 0;
  m.settle=pair || busy ? 0 : Math.max(0,m.settle-dt/.51,m.sprint*(1-stride));
  m.stride=grounded ? damp(m.stride,stride,dt) : 0;
  m.sprint=busy || pair ? 0 : damp(m.sprint,run,dt);
  m.brace=busy || pair ? 0 : damp(m.brace,braced,dt);
  const pivot=rebase ? 0 : Math.atan2(Math.sin(turn),Math.cos(turn))/(dt*5);
  m.pivot+= (Math.min(1,Math.max(-1,pivot))-m.pivot)*(1-Math.exp(-9*dt));
  m.lateral+= (side*stride-m.lateral)*(1-Math.exp(-12*dt));
  if (moving) {
    // Shorter shuffling steps must cover less ground per cycle. Otherwise
    // the officer slides on a nearly stationary foot during a slow return.
    const length=(1.18+.75*m.sprint+.13*m.offset)*Math.max(.30,stride);
    const distance=speed*dt/length;
    m.cycle=(1+m.cycle+(reverse ? -distance : distance))%1;
  }
}

// The current contact can change after the movement solver. Honor that
// transition immediately even if the movement record is one tick behind.
export function officerCue(out,a,c,elapsed,calm) {
  out.sprint=out.gait=out.cycle=out.brace=out.unwind=out.settle=out.pivot=out.lateral=0;
  out.bend=out.hop=out.plant=out.compress=0;
  const m=a.motion, v=a.duel;
  if (out.legHit) {
    // Sit onto the sound leg, then hop in short steps. For the first
    // 60% of each step its boot travels back exactly as far as the body
    // advances. A walking helper limits this motion until the grip settles.
    out.bend=ramp(a.careTime/.18)*ramp(a.extraction/.55);
    if (!m || calm) return;
    const length=.56, phase=(m.limpDistance/length+.3)%1;
    const flight=Math.max(0,(phase-.6)/.4);
    const stride=m.stride*out.bend*(a.boarding || (a.routeAge && !a.crew?.length) ? 1 : out.supportGrip);
    out.plant=length*(phase-.3-ramp(flight))*stride;
    out.hop=Math.sin(Math.PI*flight)**2*stride;
    out.compress=Math.sin(Math.PI*Math.min(1,phase/.6))**2*stride;
    return;
  }
  if (!m || calm || v?.action || v?.fall || v?.stun || v?.reaction || v?.panelHit ||
      a.state==='stumble' || a.state==='recover' || a.slipAge>=0 || a.held || out.beacon) return;
  const pair=participant(a,c) || a.paired;
  out.gait=m.stride;
  out.cycle=m.cycle;
  out.lateral=m.lateral*m.stride;
  if (!pair) {
    out.sprint=m.sprint;
    out.pivot=m.pivot*m.stride;
    out.brace=m.brace;
    out.settle=m.settle;
    if (a.id!==c?.releasedId && !v?.reach && !v?.withdraw) out.unwind=m.unwind;
    if (m.role==='watch' && !out.active && !a.touching && !a.dispersing && !v?.brain?.looking) {
      const beat=elapsed*(1.12+.3*m.offset)+6.28*m.offset;
      out.glance=.36*ramp(m.age/.54)*Math.sin(beat)*ramp((Math.cos(beat*.53)+.34)*1.4);
    }
  }
  // A confirmed release has its own arm gesture. Keep the same heading
  // fade even when that gesture suppresses the ordinary arm animation.
  const heading = a.id===c?.releasedId ? m.unwind : out.unwind;
  if (m.tracking && (a.id===c?.ownerId || !pair && heading)) {
    const diff=m.facing-out.yaw;
    out.yaw+=Math.atan2(Math.sin(diff),Math.cos(diff))*(pair ? out.warn : heading);
  }
  out.active ||= Math.max(out.gait,out.sprint,out.brace,out.settle,out.unwind,Math.abs(out.glance))>.01;
}
