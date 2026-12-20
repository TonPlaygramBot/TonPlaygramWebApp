import { clearPath, sweep } from './arcadePhysics.mjs';
import { toLocal } from './cityWalk.mjs';
import { eligible, noPatient, patient } from './fieldTeams.mjs';
import { debit } from './impactCost.mjs';
import { noteIncident } from './recovery.mjs';
import { contactResponse } from './playerResponse.mjs';
import { kerbZ } from './vanBoarding.mjs';
import { toptaniIndex } from './toptani.mjs';
import { capsuleRestY, launchKartMist, mistRadius, signalDuration } from './mistLight.mjs';

// A small return shuttle for the first-aid team. The entrance bay ends
// before the first truck and leaves a path to the street pickups. The
// passenger side faces the gathering. Reverse out on the same clear strip.
const home = -1.8, farStop = -15;
const radius = 11;

// Reserve the return lane even when the truck is out for service. Its
// rotated body reaches at most 3.73 m from centre, the shuttle another
// 1.05 m, leaving over .7 m between the two vehicles at the stop.
function shuttleStop(trucks,van) {
  let stop=farStop;
  for (const t of trucks) {
    // Even in the wide theatre bay the attendant walks in the shuttle
    // lane. Keep that approach open for the entire gathering.
    if (t.reserveUnit || t.x>=0) continue;
    const front=t.formation?.front ?? t.homeZ ?? t.z;
    stop=Math.max(stop,front+5.5);
  }
  // Toptani's medical door opens across the approach to the truck.
  // Leave the stretcher and its two escorts a clear path to the kerb.
  if (van?.district===toptaniIndex) stop=Math.max(stop,kerbZ(van)+2.65);
  return Math.min(home,stop);
}

export function createSupportKart() {
  return {x:-7.48,z:home,speed:0,distance:0,signal:0,phase:'ready',supporting:0};
}

/** @param {'gas'|'rubber'} kind */
function patrolKart(kind,x,z) {
  return {kind,x,z,yaw:Math.PI,speed:0,distance:0,phase:'idle',
    aim:0,recoil:0,cooldown:0,age:0,targetId:/** @type {number|null} */ (null),
    targetX:x-1.01,targetY:kind==='gas' ? capsuleRestY : 1.02,targetZ:z+6,
    round:{active:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,life:0}};
}

export function createSupportKarts(z=-16, junction=false) {
  return [patrolKart('gas',junction ? -5.8 : -4.3,z),patrolKart('rubber',5.3,z)];
}

// World position of the passenger's release hand or launcher end. The
// passenger rig and fixed-step flight use exactly the same moving pivot.
/** @param {{x:number,z:number}} [target] */
export function supportMuzzle(k,out,target) {
  const c=Math.cos(k.yaw), sn=Math.sin(k.yaw);
  const x=k.x+1.01*c-.13*sn, z=k.z-1.01*sn-.13*c;
  const dx=(target?.x??k.targetX)-x, dz=(target?.z??k.targetZ)-z;
  const scale=.39/Math.max(.01,Math.hypot(dx,dz));
  out.x=x+dx*scale;
  out.y=k.kind==='gas' ? 1.34 : 1.24;
  out.z=z+dz*scale;
  return out;
}

// Keep the moving chassis and its side seat solid for pedestrians. Slide
// along the nearest edge rather than pushing people down the road.
export function keepBySupportKarts(person,field) {
  if (!field?.supportKarts || person.hidden || person.visible===false || Math.abs(person.level||0)>.4) return;
  for (const k of field.supportKarts) {
    const x=person.x-(k.x-.33), z=person.z-k.z;
    const across=1.32-Math.abs(x), along=1.45-Math.abs(z);
    if (across<=0 || along<=0) continue;
    if (across<along) {
      person.x+=(x<0?-across:across);
      person.vx=0;
    } else {
      person.z+=(z<0?-along:along);
      person.vz=0;
    }
  }
}

function occupied(s,k,z) {
  const dir = Math.sign(z-k.z);
  // One short sweep ahead of the full width, including the side seat.
  const x = k.x+(k.kind ? -.33 : .23);
  if (sweep(s,{x,z:k.z},{x,z:z+dir*.14},.995,null)) return true;
  function inPath(p,margin) {
    return !p.hidden && p.visible!==false && Math.abs(p.x-x)<1+margin &&
      Math.abs(p.z-z)<1.05+margin && dir*(p.z-k.z)>-.01;
  }
  if (inPath(s.player,.65)) return true;
  for (const p of s.session.field.press.crew) if (inPath(p,.55)) return true;
  for (const a of s.session.crowd.agents) if (inPath(a,.55)) return true;
  const {district,ride} = s.tour;
  for (const id of ride.near) if (inPath(toLocal(district,ride.parked[id]),1.25)) return true;
  return false;
}

const needsHelp = p=>eligible(p) && Math.abs(p.level??0)<.35;
const marcherNeedsHelp = p=>p.side>0 && needsHelp(p);

// Both drivers follow the back of the formation. Ignore outlying officers
// at the service bays, and avoid chasing the sway of an individual walker.
function drive(s,k,goal,dt) {
  const dz=goal-k.z;
  const brake=k.phase==='aim' || k.phase==='flight';
  const desired=brake || Math.abs(dz)<.36 ? 0 : Math.sign(dz)*Math.min(3.45,Math.sqrt(7*Math.abs(dz)));
  // Stop during the visible wind-up, even if the formation was moving
  // when the passenger spotted the attack.
  const change=(brake ? 7 : 4)*dt;
  k.speed+=Math.min(change,Math.max(-change,desired-k.speed));
  if (!k.speed) return;
  const step=k.speed*dt;
  if (occupied(s,k,k.z+step)) { k.speed=0; return; }
  k.z+=step;
  k.distance+=step;
}

// A glance at a bystander, an equipped item or an ordinary call is never
// enough. Only the visible part of a committed attack opens a warning.
function attacking(s,id) {
  const action=(id===-1 ? s.duel.player : s.duel.actors[id].duel).action;
  return id===-1 && s.session.pushTime>.25 ||
    action && action.kind!=='bloom' && (action.phase==='active' || action.phase==='follow' && action.spent);
}

function exposed(s,id) {
  const player=id===-1, a=player ? s.player : s.duel.actors[id];
  if (!a || a.hidden || a.visible===false || a.held || a.paired || a.dispersing || a.helper || a.knockedOut ||
      a.receiving || a.injury || a.eyeSting || a.immune || Math.abs(a.level||0)>.35 ||
      a.state==='stumble' || a.state==='recover' || a.state==='surrender') return;
  if (player) {
    if (s.session.dash || s.stagger || s.session.field.player.immune || s.slip.age>=0) return;
  } else if (a.faction!=='marcher') return;
  const pose=player ? s.duel.player : a.duel;
  if (!pose.fall && !pose.stun && !pose.immunity && !pose.dash && pose.health>0) return a;
}

// The press crew stands outside the duel roster. Let them occlude a
// projectile, without ever assigning them a combat ID or a hit reaction.
function pressBetween(s,a,b) {
  const x=b.x-a.x,z=b.z-a.z,len=x*x+z*z;
  for (const p of s.session.field.press.crew) {
    if (p.hidden || p.visible===false) continue;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(len||1)));
    if ((p.x-a.x-t*x)**2+(p.z-a.z-t*z)**2<.38**2) return true;
  }
  return false;
}

// -2 is outside the player/roster ID space. The shared sweep therefore
// includes both teams. An intervening officer can stop a rubber round.
const kartAuthor=-2, roundRadius=.055;
function visible(s,k,id,a) {
  const dx=a.x-k.x+1.01, dz=a.z-k.z-.13, d2=dx*dx+dz*dz;
  if (d2<3.2**2 || d2>18**2 || dz<.55*Math.sqrt(d2)) return false;
  const from=supportMuzzle(k,{},a), to={x:a.x,y:1.02,z:a.z};
  if (!clearPath(s,from,to)) return false;
  return k.kind==='gas' || (!pressBetween(s,from,to) &&
    sweep(s,from,to,roundRadius,kartAuthor)?.target===id);
}

// A nearby exchange can still be waiting for a gesture to finish before
// the pair is reserved. Check both people against the locked landing spot.
// Once airborne, the capsule and cloud use the ordinary exposure rules.
function clearLanding(s,x,z) {
  const actors=s.duel.actors;
  for (const a of actors) {
    if (a.faction!=='police' || a.hidden || a.visible===false) continue;
    const p=actors[a.id===s.contact.attendingId ? s.contact.marcherId : a.contactId];
    if (p?.faction!=='marcher' || p.hidden || p.visible===false) continue;
    if ((a.x-x)**2+(a.z-z)**2<mistRadius**2 || (p.x-x)**2+(p.z-z)**2<mistRadius**2) return false;
  }
  return true;
}

function warn(s,k,other) {
  if (k.kind==='gas' && s.duel.light.phase!=='idle') return;
  let best=Infinity;
  for (let i=-1;i<s.duel.actors.length;i++) {
    if (i===other.targetId || !attacking(s,i)) continue;
    const a=exposed(s,i);
    if (!a) continue;
    const distance=(a.x-k.x+1.01)**2+(a.z-k.z)**2;
    if (distance>=best || !visible(s,k,i,a)) continue;
    if (k.kind==='gas' && !clearLanding(s,a.x,a.z)) continue;
    // When either passenger could respond, leave the right flank to
    // the closer kart. Never assign the same person to both at once.
    if (k.kind==='gas' && !other.cooldown && other.targetId===null &&
        (a.x-other.x+1.01)**2+(a.z-other.z)**2<distance &&
        visible(s,other,i,a)) continue;
    best=distance;
    k.targetId=i;
    k.targetX=a.x;
    k.targetZ=a.z;
  }
  if (k.targetId===null) return;
  k.phase='aim';
  k.age=0;
  if (k.targetId===-1) {
    s.notice=k.kind==='gas' ? 'FNSH · Gaz' : 'FNSH · Plumb gome';
    s.noticeTime=1.2;
    s.events.push('crackle');
  }
}

function rubberContact(s,hit) {
  const player=hit.target===-1, a=exposed(s,hit.target);
  if (!a) return;
  const pose=player ? s.duel.player : a.duel;
  const blocked=hit.material==='shield' || player && s.session.guard;
  if (player) {
    contactResponse(s.feedback,hit.dx,hit.dz,blocked);
    s.events.push(blocked ? 'clashCall' : 'hit');
    pose.armor=s.armor;
  }
  pose.dx=hit.dx; pose.dz=hit.dz;
  pose.contactSpan=pose.reaction=blocked ? .24 : .42;
  pose.softContact=blocked || pose.armor>=8;
  if (blocked) { pose.panelHit=.24; return; }
  const points=debit(pose,8,1);
  noteIncident(s,{...hit,result:'hit',kind:'rubber',points});
  pose.stun=.18;
  pose.immunity=1.12;
  if (player) s.armor=pose.armor;
  const body=player ? s : a;
  body.stamina=pose.stamina=Math.max(0,body.stamina-6);
}

function rest(k) {
  k.phase='cooldown';
  k.targetId=null;
  k.round.active=false;
  k.age=k.aim=k.recoil=0;
  k.cooldown=Math.max(k.cooldown,.65);
}

function launch(s,k) {
  const from=supportMuzzle(k,k.round);
  const dx=k.targetX-from.x, dz=k.targetZ-from.z;
  if (k.kind==='gas') {
    if (!launchKartMist(s.duel.light,from,{x:k.targetX,z:k.targetZ})) return rest(k);
    k.cooldown=11;
  } else {
    const time=Math.hypot(dx,dz)/21;
    from.active=true;
    from.vx=dx/time;
    from.vy=(k.targetY-from.y)/time;
    from.vz=dz/time;
    from.life=time;
    k.cooldown=6;
  }
  k.age=0;
  k.phase='flight';
  k.recoil=1;
}

function flight(s,k,dt) {
  k.age+=dt;
  k.recoil=Math.max(0,1-k.age/.23);
  k.aim=Math.max(0,1-k.age/.43);
  const r=k.round;
  if (r.active) {
    const step=Math.min(dt,r.life);
    const next={x:r.x+step*r.vx,y:r.y+step*r.vy,z:r.z+step*r.vz};
    const hit=sweep(s,r,next,roundRadius,kartAuthor);
    if (pressBetween(s,r,next)) r.active=false;
    else if (hit) {
      if (hit.target===k.targetId) rubberContact(s,hit);
      r.active=false;
    } else {
      Object.assign(r,next);
      r.life-=step;
      if (r.life<1e-8) r.active=false;
    }
  }
  if (!r.active && k.age>=.43) rest(k);
}

function patrol(s,dt) {
  const {crowd,field,director,camera}=s.session;
  let rear=Infinity;
  for (const a of crowd.agents) {
    // A side post is part of this rank. A visitor walking to a separate
    // reserve vehicle or an officer on a run must not steer both karts.
    if (a.unit==='fnsh' && !a.hidden && !a.boarding && !a.knockedOut && !a.limping && !a.evac &&
        a.visible!==false && !a.rush && !s.trucks[a.bayIndex]?.reserveUnit && !a.duel.withdraw)
      rear=Math.min(rear,a.z);
  }
  // At the corner both karts stay behind the two fixed posts. Following
  // a moving row here would drive the right kart across the side exit.
  const junction=s.tour.district===toptaniIndex;
  const goal=junction ? -57.8 : Math.max(-69,Math.min(director.focus.z-5.5,rear-2.55));
  const pair=field.supportKarts ??= createSupportKarts(goal,junction);
  const hold=!Number.isFinite(rear) || crowd.line?.time>0 || s.contact.risk || s.contact.respite ||
    director.event==='calm' || director.event==='disperse' ||
    camera.kind==='spectator' || camera.kind==='overview';
  for (const k of pair) {
    k.cooldown=Math.max(0,k.cooldown-dt);
    if (hold && (k.phase==='aim' || k.phase==='flight')) rest(k);
    drive(s,k,goal,dt);
    if (hold) continue;
    if (k.phase==='flight') { flight(s,k,dt); continue; }
    if (k.cooldown>0) continue;
    if (k.phase!=='aim') {
      k.phase='idle';
      warn(s,k,k===pair[0] ? pair[1] : pair[0]);
    }
    if (k.phase!=='aim') continue;
    // Aim only where the attack was witnessed. A sidestep can beat the
    // shot. A lost line of sight cancels it rather than reacquiring.
    const a=exposed(s,k.targetId);
    if (!a || !visible(s,k,k.targetId,a) || (a.x-k.targetX)**2+(a.z-k.targetZ)**2>1.65**2 ||
        k.kind==='gas' && !clearLanding(s,k.targetX,k.targetZ)) {
      rest(k);
      continue;
    }
    k.age+=dt;
    const delay=k.kind==='gas' ? signalDuration : .64;
    k.aim=Math.min(1,k.age/delay);
    if (k.age+1e-8>=delay) launch(s,k);
  }
}

// Reinforce an existing, uninterrupted volunteer visit. The field team
// remains the sole owner of assignment, interruption, completion and rewards.
function currentPatient(s,k,h) {
  if (!h.aiding || h.patient===noPatient) return;
  const p=patient(s,h.patient);
  if (!p || p.assigned!==h.id || !(p.help>0) || !needsHelp(p) ||
      (p.x-k.x)**2 + (p.z-k.z)**2 > radius*radius || !clearPath(s,k,p)) return;
  return p;
}

export function stepSupportKart(s,dt) {
  const u=s.session, f=u?.field;
  if (!(dt>0) || !Number.isFinite(dt) || s.outcome || s.paused || !f || u.mode!=='free' || !s.tour?.ride || s.tour.walking) return;
  patrol(s,dt);
  const k=f.kart ??= createSupportKart();
  // Follow the public gathering, never a particular participant. Injuries
  // change the signal and request a stop, not the vehicle's heading.
  const present = needsHelp(f.player) || f.press.crew.some(needsHelp) ||
    u.crowd.agents.some(marcherNeedsHelp);
  const busy=present || u.director.event==='arrival' || u.director.event==='march' ||
    u.director.event==='clash' || u.director.event==='disperse';
  const stop=shuttleStop(s.trucks,s.duel.van);
  const goal=busy ? Math.max(stop,Math.min(home,u.director.focus.z+4)) : home;
  const delta=goal-k.z;
  const direction=Math.sign(delta);
  const wanted=direction*Math.min(direction<0?3.7:1.8,Math.sqrt(8*Math.abs(delta)));
  const speed=k.speed+Math.max(-dt*4,Math.min(dt*4,wanted-k.speed));
  const travel=Math.sign(speed)===direction && Math.abs(delta)<=Math.abs(speed*dt) ? delta : speed*dt;
  // A call can end while the shuttle is braking towards the truck.
  const z=Math.max(Math.min(k.z,stop),k.z+travel);
  const blocked=z!==k.z && occupied(s,k,z);
  if (!blocked) k.z=z;
  k.distance=home-k.z;
  k.speed=blocked || k.z===goal || k.z===stop && speed<0 ? 0 : speed;
  k.phase=blocked?'yield':k.speed<0?'arrive':k.speed>0?'return':busy?'support':'ready';
  k.signal=Math.max(0,Math.min(1,k.signal+(present && !k.speed ? 3 : -5)*dt));
  k.supporting=0;
  if (present && !k.speed && k.signal>=.5) {
    for (const id of f.helpers) {
      const p=currentPatient(s,k,u.crowd.agents[id]);
      if (!p) continue;
      p.help+=dt*.5;
      k.supporting++;
    }
  }
}
