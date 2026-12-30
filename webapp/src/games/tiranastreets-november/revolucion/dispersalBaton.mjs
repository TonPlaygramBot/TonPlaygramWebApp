// A short, committed NPC gesture during the Career opening. It belongs to
// the existing arcade timeline, but never starts a duel with the player.
import { clearPath, sweep } from './arcadePhysics.mjs';
import { unavailableOfficer } from './evacuation.mjs';

const zones = ['body','leg','body','head'];
// Local cap positions in metres at the contact beat, including the
// wrist offset and knee bend. Checked against both skinned officer rigs
// in the pose suite, without loading either mesh into the simulation.
export const dispersalTips = {
  leg: {x:.122,y:.596,z:-.904},
  body:{x:.089,y:1.146,z:-1.069},
  head:{x:.088,y:1.525,z:-1.072}
};
const inDispersal = s => s.session?.config?.career && s.session.mode==='free' &&
  s.session.pyramidOpening?.phase==='disperse' && !s.outcome && !s.contact?.surrenderTime;

function ready(s,a) {
  const v=a?.duel;
  return v && a.id>=0 && s.duel.actors[a.id]===a && !a.hidden && a.visible!==false &&
    !a.inTransit && !a.relocating && !a.held && !a.paired && !a.helper && !a.rescue &&
    !a.injury && !a.eyeSting && !a.slipping && a.state!=='stumble' && a.state!=='recover' &&
    !v.stun && !v.fall && !v.withdraw && !v.rejoin && !v.reach;
}

function available(s,o) {
  return ready(s,o) && o.faction==='police' && (o.unit==='fnsh' || o.unit==='shqiponjat') &&
    !unavailableOfficer(o) && !o.fallingBack && !o.retreating && !o.extinguishing &&
    !o.duel.shieldShock && !o.duel.painted && !o.custodyPose && !o.responding &&
    o.id!==s.contact?.ownerId && o.id!==s.contact?.attendingId && o.id!==s.contact?.replyId;
}

function close(s,o,m) {
  if (!ready(s,m) || m.faction!=='marcher' || m.z>1.6 || m.immune || m.duel.immunity ||
      m.duel.batonContact?.collapsed ||
      m.supportFor>=0 || m.receiving || m.state==='surrender') return false;
  const r2=(m.x-o.x)**2+(m.z-o.z)**2;
  return r2>.01 && r2<=1.38**2 && Math.abs((o.level || 0)-(m.level || 0))<.38;
}

export function requestDispersalBaton(s,o,m) {
  if (s.paused || !inDispersal(s) || !available(s,o) || o.duel.action || o.duel.rest ||
      o.duel.dash || o.stamina<12 || !close(s,o,m) || !clearPath(s,o,m)) return false;
  const v=o.duel;
  o.yaw=Math.atan2(o.x-m.x,o.z-m.z);
  v.facing=-o.yaw;
  v.guard=o.shield=0;
  v.action={id:++s.duel.serial,author:o.id,kind:'pad',variant:'jab',time:s.elapsed,
    batonTarget:m.id,batonZone:zones[(o.id+v.turn++)%zones.length],batonYaw:o.yaw,
    age:0,phase:'wind',wind:.16,active:.14,follow:.15,recovery:.35,
    spent:false,resolved:false,charge:0,targets:[],hand:null};
  return true;
}

function contact(s,o,m,a) {
  if (!close(s,o,m)) return null;
  const x=o.x,z=o.z, dx=-Math.sin(a.batonYaw), dz=-Math.cos(a.batonYaw);
  // Also check the current pose. The regular projectile sweep spans the
  // previous tick and could otherwise catch someone who already sidestepped.
  if ((m.x-x)*dx+(m.z-z)*dz<=0 || Math.abs((m.x-x)*dz-(m.z-z)*dx)>.34) return null;
  const tip=dispersalTips[a.batonZone], y=(o.level || 0)+tip.y;
  const hit=sweep(s,{x,y,z},{x:x-dz*tip.x-dx*tip.z,y,z:z+dx*tip.x-dz*tip.z},.07,o.id);
  return hit?.material==='body' && hit.target===m.id ? hit : null;
}

function react(s,m,a,hit) {
  const v=m.duel;
  const count=v.batonContact && s.elapsed-v.batonContact.at<=3 ? v.batonContact.count+1 : 1;
  // Once a marcher has gone down, leave room to recover and run.
  // They cannot be knocked down in a loop at the exit.
  v.batonContact={at:s.elapsed,count,collapsed:count>=3};
  v.contactZone=a.batonZone;
  v.softContact=false;
  v.dx=hit.dx;
  v.dz=hit.dz;
  v.reaction=v.contactSpan=a.batonZone==='leg' ? .46 : .38;
  v.stun=.18;
  v.immunity=.48;
  v.guard=0;
  m.vx+=hit.dx*1.7;
  m.vz+=hit.dz*1.7;
  m.morale=v.morale=Math.max(0,m.morale-5);
  if (count>=3) {
    v.fall=1.3;
    v.immunity=2.12;
  }
}

// Full simulation supplies the existing hit reporter. While observing a
// district the same swing runs silently, without score or player contact.
export function advanceDispersalBaton(s,o,dt,report,interrupt) {
  const v=o.duel,a=v.action;
  if (!inDispersal(s) || !available(s,o) || a.author!==o.id) {
    v.action=null;
    return;
  }
  o.yaw=a.batonYaw;
  v.facing=-o.yaw;
  v.guard=o.shield=0;
  a.age+=dt;
  const phase=a.age-a.wind;
  a.phase=phase<0 ? 'wind' : phase<a.active ? 'active' : phase<a.active+a.follow ? 'follow' : 'recover';
  if (!a.spent && phase>=.5*a.active) {
    a.spent=true;
    const m=s.duel.actors[a.batonTarget];
    // A slow observed tick may cross the contact beat. If it also
    // skipped the entire follow-through, discard the stale gesture.
    const hit=a.phase!=='recover' && contact(s,o,m,a);
    if (hit) {
      interrupt?.(s,m,m.duel);
      react(s,m,a,hit);
      report?.(s,a,'hit',hit);
    }
    a.resolved=true;
  }
  if (phase>=a.active+a.follow+a.recovery) v.action=null;
}

// advanceDistrict already ages immunity in observed districts. An idle
// local player skips arcade recovery, so age that timer here in this case.
export function stepObservedBatons(s,dt,idleLocal=false) {
  if (!s.session?.pyramidOpening || s.paused || !(dt>0)) return;
  for (const actor of s.duel.actors) {
    const v=actor.duel;
    if (v?.batonContact) {
      v.stun=Math.max(0,v.stun-dt);
      v.fall=Math.max(0,v.fall-dt);
      v.reaction=Math.max(0,v.reaction-dt);
      if (!v.reaction) v.contactSpan=0;
      if (idleLocal) v.immunity=Math.max(0,v.immunity-dt);
      if (s.elapsed-v.batonContact.at>3 && (!v.batonContact.collapsed || !inDispersal(s))) v.batonContact=undefined;
    }
  }
  for (const actor of s.duel.actors) {
    if (actor.duel?.action?.batonTarget!=null) advanceDispersalBaton(s,actor,dt);
  }
}
