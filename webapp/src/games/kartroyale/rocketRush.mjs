// Local, three-lap exhibition. The same race-item simulation resolves every
// shot. Only the supply rule and shield timing differ from a pickup race.
export const ROCKET_IMPACT=Object.freeze({hitImmunity:1.5,tumbleDuration:.92});
export const rushTumbling=r=>r.rollTime>0 ||
  r.itemHitImmunity>ROCKET_IMPACT.hitImmunity-ROCKET_IMPACT.tumbleDuration;
export const RUSH = Object.freeze({
  reload:3.2, recharge:5.6, shield:1.1, perfect:.34, bonus:.75, goal:3, passWindow:3.5, passTurbo:.85
});

export function equipRush(racers) {
  for (const r of racers) {
    r.raceItem='rocket';
    r.rush={
      reload:0, recharge:0, perfectWindow:0, shieldHeld:false,
      passes:0, chase:null, aim:'', aimTime:0, aimId:null, launchKick:0, shots:0, rearShots:0, rearHits:0, hits:0, blocks:0, perfects:0, lastCue:'', cueTime:0
    };
  }
}

export function rushStatus(r) {
  const mode=r?.rush;
  if (!mode) return;
  return {
    passes:mode.passes, chase:mode.chase?.remaining??0,
    reload:mode.reload, recharge:mode.recharge, armed:!!mode.perfectWindow,
    ready:!mode.reload&&!r.itemRocket&&!r.airborne&&!rushTumbling(r),
    shots:mode.shots,rearShots:mode.rearShots,rearHits:mode.rearHits,hits:mode.hits,blocks:mode.blocks,perfects:mode.perfects,
    cue:mode.cueTime>0 ? mode.lastCue : ''
  };
}

// The first predicted crossing occupies the lane even if its shield
// would absorb the shot. Use signed velocity so a chasing kart closes
// faster on a rear shot. A miss stays a miss, there is no homing.
export function rushLine(r,racers,speed,life,rear=false) {
  const sign=rear?-1:1, s=Math.sin(r.yaw)*sign,c=Math.cos(r.yaw)*sign;
  let nearest=life,target=null;
  for(const o of racers) {
    if(o===r || o.disconnected || o.retired || o.finished || o.airborne ||
        Math.abs((o.groundY||0)-(r.groundY||0))>2.5)continue;
    const dx=o.x-r.x, dz=o.z-r.z, ahead=dx*s+dz*c;
    if(ahead<3 || ahead>(rear?32:46))continue;
    const heading=(o.velocityYaw??o.yaw)-r.yaw;
    const eta=(ahead-(r.bodyLength||2)*.5-.5)/(speed-sign*Math.cos(heading)*o.speed);
    if(!(eta>0 && eta<=nearest) || Math.abs(dx*c-dz*s+sign*Math.sin(heading)*o.speed*eta)>1.32)continue;
    if(eta===nearest && target && String(o.id)>String(target.id))continue;
    nearest=eta;
    target=o;
  }
  return target && !(target.itemShield>nearest || target.itemHitImmunity>nearest) ? target : null;
}

export function rushShot(r,racers,speed,life) {
  return !!(rushLine(r,racers,speed,life) || rushLine(r,racers,speed,life,true));
}

export function rushWindup(slot,rear) {
  return .20+.045*(slot%3)+(rear ? .17 : 0);
}

// Give every rival a visible preparation. Recheck at release so changing
// lanes, lifting off a jump or blocking can spoil a shot. Never transfer
// an accumulated wind-up to another driver.
export function windUpRush(r,racers,dt,speed,life) {
  const m=r.rush;
  let front,back;
  if(r.input?.useItem && r.raceItem==='rocket' && !r.airborne && !r.itemRocket && !r.reversing && !rushTumbling(r)) {
    front=rushLine(r,racers,speed,life);
    if(!front)back=rushLine(r,racers,speed,life,true);
  }
  const aim=front?'front':back?'rear':'', rival=front||back;
  if(!rival || m.aim!==aim || m.aimId!==rival.id) {
    m.aim=aim;
    m.aimId=rival?.id??null;
    m.aimTime=aim ? rushWindup(r.slot,!!back) : 0;
    return '';
  }
  m.aimTime=Math.max(0,m.aimTime-dt);
  if(m.aimTime>0)return '';
  m.aim='';m.aimId=null;
  return aim;
}

// Guard cues and AI reactions use the relative motion of a real rocket.
// A projectile moving away, on another level or about to expire is harmless.
export function rushApproach(r,other) {
  const p=other.itemRocket;
  if(!p || other===r || other.finished || other.retired || other.disconnected ||
      Math.abs(p.y-(r.groundY||0)-.65)>2.5)return Infinity;
  const dx=p.x-r.x,dz=p.z-r.z;
  const vx=p.vx-Math.sin(r.velocityYaw??r.yaw)*r.speed;
  const vz=p.vz-Math.cos(r.velocityYaw??r.yaw)*r.speed;
  const eta=-(dx*vx+dz*vz)/(vx*vx+vz*vz||1);
  return eta>0 && eta<=p.life && Math.hypot(dx+vx*eta,dz+vz*eta)<1.5 ? eta : Infinity;
}

function defend(r,racers) {
  const lead=.18+(r.slot%3)*.18;
  for(const other of racers) {
    const eta=rushApproach(r,other);
    if(eta>.075 && eta<=lead)return true;
  }
  return false;
}

// A forward hit opens one overtake opportunity on the same lap of road.
// Keep only scalar receipts, never a circular reference to another racer.
const rolling=r=>r && !r.finished && !r.retired && !r.disconnected && !r.reversing &&
  !r.waterRecovery && !r.rollTime && r.speed>1;

export function markRushPass(r,target,length) {
  const gap=(target.progress-r.progress)*length;
  if(!(gap>0 && gap<=48) || !rolling(r) || !rolling(target) ||
     Math.cos(r.yaw-target.yaw)<.7)return;
  r.rush.chase={id:target.id, remaining:RUSH.passWindow, gap, held:0,
    sourceReset:r.recoveryAt, targetReset:target.recoveryAt, impact:r.impactId};
}

export function stepRushPass(r,racers,length,dt) {
  const m=r.rush, chase=m.chase;
  if(!chase)return;
  const target=racers.find(o=>o.id===chase.id);
  const gap=target?(target.progress-r.progress)*length:Infinity;
  chase.remaining-=dt;
  // Reset, respawn, a new impact on the pursuer, or leaving this stretch
  // cancels the opportunity. A lap-line crossing keeps unwrapped progress.
  if(chase.remaining<=0 || !rolling(r) || !rolling(target) || r.impactId!==chase.impact ||
     r.recoveryAt!==chase.sourceReset || target.recoveryAt!==chase.targetReset ||
     !Number.isFinite(gap) || Math.abs(chase.gap-gap)>6 || Math.abs(gap)>50 ||
     Math.abs((r.groundY||0)-(target.groundY||0))>2.5 ||
     Math.hypot(r.x-target.x,r.z-target.z)>52) {
    m.chase=null;
    return;
  }
  chase.gap=gap;
  chase.held=gap<=-1.5 && !r.airborne && Math.cos(r.yaw-target.yaw)>.7 ? chase.held+dt : 0;
  if(chase.held<.2)return;
  m.chase=null;
  m.passes++;
  m.lastCue='pass';
  m.cueTime=1.15;
  r.turbo=Math.max(r.turbo||0,RUSH.passTurbo);
  r.boostEvent=(r.boostEvent||0)+1;
}

// Run before the first launch of the tick so grid order never gives a
// defender an extra frame to react.
export function stepRush(racers,dt) {
  for(const r of racers) {
    const m=r.rush;
    if (!m || r.finished || r.disconnected || r.retired) continue;
    r.itemShield=Math.max(0,r.itemShield-dt);
    m.cueTime=Math.max(0,m.cueTime-dt);
    m.recharge=Math.max(0,m.recharge-dt);
    m.perfectWindow=Math.max(0,m.perfectWindow-dt);
    m.reload=Math.max(0,m.reload-dt);
    m.launchKick=Math.max(0,m.launchKick-dt/.26);
    if (!m.reload && !r.itemRocket) r.raceItem='rocket';
    const guard=r.ai ? !m.recharge && !r.airborne && defend(r,racers) : !!r.input?.shield;
    if(guard && !m.shieldHeld && m.recharge===0) {
      r.itemShield=RUSH.shield;
      m.recharge=RUSH.recharge;
      m.perfectWindow=RUSH.perfect;
    }
    m.shieldHeld=guard;
  }
}

export function rushBlock(r) {
  const m=r.rush;
  m.blocks++;
  if (m.lastCue!=='counter' || m.cueTime<=0) m.lastCue='blocked';
  m.cueTime=.85;
  if (!m.perfectWindow) return false;
  m.perfectWindow=0;
  m.perfects++;
  m.lastCue='counter';
  m.reload=0;
  if(!r.itemRocket)r.raceItem='rocket';
  r.turbo=Math.max(r.turbo||0,RUSH.bonus);
  r.boostEvent=(r.boostEvent||0)+1;
  return true;
}
