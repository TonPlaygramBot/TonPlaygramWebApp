// Local, three-lap exhibition. The same race-item simulation resolves every
// shot. Only the supply rule and shield timing differ from a pickup race.
export const RUSH = Object.freeze({
  reload:3.2, recharge:5.6, shield:1.1, perfect:.34, bonus:.75, goal:3
});

export function equipRush(racers) {
  for (const r of racers) {
    r.raceItem='rocket';
    r.rush={
      reload:0, recharge:0, perfectWindow:0, shieldHeld:false,
      launchKick:0, shots:0, hits:0, blocks:0, perfects:0, lastCue:'', cueTime:0
    };
  }
}

export function rushStatus(r) {
  const mode=r?.rush;
  if (!mode) return;
  return {
    reload:mode.reload, recharge:mode.recharge, armed:!!mode.perfectWindow,
    ready:!mode.reload&&!r.itemRocket&&!r.airborne,
    shots:mode.shots,hits:mode.hits,blocks:mode.blocks,perfects:mode.perfects,
    cue:mode.cueTime>0 ? mode.lastCue : ''
  };
}

// Estimate lane overlap at arrival, never steer a rocket after launch.
// A shielded or recovering opponent still blocks the lane to a second kart.
export function rushShot(r,racers,speed,life) {
  const s=Math.sin(r.yaw), c=Math.cos(r.yaw);
  let nearest=life, clear=false;
  for (const o of racers) {
    if (o===r || o.disconnected || o.retired || o.finished || o.airborne ||
        Math.abs((o.groundY||0)-(r.groundY||0))>2.5) continue;
    const dx=o.x-r.x,dz=o.z-r.z, ahead=dx*s+dz*c;
    if (ahead<3 || ahead>46) continue;
    const heading=(o.velocityYaw??o.yaw)-r.yaw;
    const eta=(ahead-1.5)/(speed-Math.cos(heading)*o.speed);
    if (!(eta>0 && eta<nearest)) continue;
    if (Math.abs(dx*c-dz*s+Math.sin(heading)*o.speed*eta)>1.32) continue;
    nearest=eta;
    clear=!(o.itemShield>eta || o.itemHitImmunity>eta);
  }
  return clear;
}

// Rivals react to the projectile in their lane, not to another player's
// input. Their timing varies by grid slot. Very short shots can beat them.
function defend(r,racers) {
  const lead=.18+(r.slot%3)*.18;
  for (const other of racers) {
    const p=other.itemRocket;
    if(!p || other===r || other.finished || other.retired || other.disconnected ||
        Math.abs(p.y-(r.groundY||0)-.65)>2.5) continue;
    const dx=p.x-r.x,dz=p.z-r.z;
    const vx=p.vx-Math.sin(r.velocityYaw??r.yaw)*r.speed;
    const vz=p.vz-Math.cos(r.velocityYaw??r.yaw)*r.speed;
    const eta=-(dx*vx+dz*vz)/(vx*vx+vz*vz||1);
    if(eta>.075 && eta<=lead && Math.hypot(dx+vx*eta,dz+vz*eta)<1.5)return true;
  }
  return false;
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
