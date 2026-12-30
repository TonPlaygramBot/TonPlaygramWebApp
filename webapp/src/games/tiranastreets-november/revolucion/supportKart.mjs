import { ambulanceActive, ambulanceBody } from './ambulanceBody.mjs';
import { clearPath, sweep } from './arcadePhysics.mjs';
import { toLocal, toWorld } from './cityWalk.mjs';
import { eligible, noPatient, patient } from './fieldTeams.mjs';
import { exposed, patrolAuthor, patrolImpact, pressBetween } from './patrolImpact.mjs';
import { supportAdvancing, supportWithdrawing, witnessedAttack } from './supportResponse.mjs';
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
function shuttleStop(trucks,district) {
  let stop=farStop;
  for (const t of trucks) {
    // Even in the wide theatre bay the attendant walks in the shuttle
    // lane. Keep that approach open for the entire gathering.
    if (t.reserveUnit || t.x>=0) continue;
    const front=t.formation?.front ?? t.homeZ ?? t.z;
    stop=Math.max(stop,front+5.5);
  }
  // Keep the first-aid shuttle at the Toptani entrance, independently
  // of the police vans which now service the rear of the formation.
  if (district===toptaniIndex) stop=Math.max(stop,-4.55);
  return Math.min(home,stop);
}

export function createSupportKart() {
  return {x:-7.48,z:home,speed:0,distance:0,signal:0,phase:'ready',supporting:0};
}

// Local -Z is forward. Preserve the existing fleet and avoidance anchors,
// with the tandem saddle centred on the path shared by the four tyres.
import { quadCentre } from './quadSeats.mjs';
export { quadCentre };
export const rearShoulder = {x:quadCentre+.125,z:.255};

/** @param {'gas'|'rubber'} kind */
function patrolKart(kind,x,z) {
  return {kind,x,z,yaw:Math.PI,speed:0,distance:0,phase:'idle',
    riders:/** @type {number[]} */ ([]), disabled:false, charred:false, height:.9,
    fire:/** @type {ReturnType<typeof import('./vehicleFire.mjs').ignition>|null} */ (null),
    aim:0,recoil:0,cooldown:0,age:0,targetId:/** @type {number|null} */ (null),
    targetX:x-rearShoulder.x,targetY:kind==='gas' ? capsuleRestY : 1.02,targetZ:z+6,
    round:{active:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,life:0,
      focus:/** @type {ReturnType<typeof rubberFocus>} */ (null)}};
}

export function createSupportKarts(z=-16, junction=false, pyramid=false) {
  const units=[patrolKart('gas',junction ? -5.8 : -4.3,z),patrolKart('rubber',5.3,z)];
  if (pyramid) units.push(patrolKart('gas',-1.25,z),patrolKart('rubber',1.95,z));
  return units;
}

// World position of the passenger's release hand or launcher end. The
// passenger rig and fixed-step flight use exactly the same moving pivot.
/** @param {{x:number,z:number}} [target] */
export function supportMuzzle(k,out,target) {
  const c=Math.cos(k.yaw), sn=Math.sin(k.yaw);
  const x=k.x+rearShoulder.x*c+rearShoulder.z*sn, z=k.z-rearShoulder.x*sn+rearShoulder.z*c;
  const dx=(target?.x??k.targetX)-x, dz=(target?.z??k.targetZ)-z;
  const scale=.39/Math.max(.01,Math.hypot(dx,dz));
  out.x=x+dx*scale;
  // The elevated rear seat gives the passenger clearance over the pilot.
  out.y=k.kind==='gas' ? 1.84 : 1.78;
  out.z=z+dz*scale;
  return out;
}

// Slide along the nearest face of a vehicle, keeping the tangential
// part of a pedestrian's motion. The ambulance's yaw is either 0 or π.
function clearVehicle(person,centreX,centreZ,width,depth) {
  const x=person.x-centreX, z=person.z-centreZ;
  const across=width-Math.abs(x), along=depth-Math.abs(z);
  if (across<=0 || along<=0) return;
  if (across<along) {
    person.x+=(x<0?-across:across);
    person.vx=0;
  } else {
    person.z+=(z<0?-along:along);
    person.vz=0;
  }
}

export function keepBySupportKarts(person,field) {
  if (!field || person.hidden || person.visible===false || Math.abs(person.level||0)>.4) return;
  const a=field.ambulance;
  // The stretcher owns its patient. Do not separate coupled escorts,
  // officers passing through their door, or bystanders on another level.
  if (ambulanceActive(a) && !person.held && !person.paired && !person.evac && !person.boarding &&
      !person.custodyPose && !person.rescue && !(person.id==null && field.player.rescue)) {
    const {halfWidth,halfDepth,offset}=ambulanceBody;
    clearVehicle(person,a.x,a.z-offset*a.direction,halfWidth+.34,halfDepth+.34);
  }
  if (field.reserveVans && person.z< -36) for (const bay of field.reserveVans) {
    clearVehicle(person,bay.x,bay.z,bay.halfWidth+.34,bay.halfDepth+.34);
  }
  if (field.supportKarts) for (const k of field.supportKarts) {
    clearVehicle(person,k.x-quadCentre,k.z,1.32,1.45);
  }
}

function occupied(s,k,z) {
  const dir = Math.sign(z-k.z);
  // One short sweep ahead of the full width of the wheel track.
  const x = k.x+(k.kind ? -quadCentre : .23);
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

// An equipped item, wind-up or feint is not a committed attack.
function attacking(s,id) {
  const action=(id===-1 ? s.duel.player : s.duel.actors[id].duel).action;
  if (id===-1 && s.session.pushTime>.25) return true;
  if (!action?.spent || action.kind==='bloom' || action.variant==='feint') return false;
  return action.phase==='active' || action.phase==='follow';
}

const roundRadius=.055;
function visible(s,k,id,a) {
  const dx=a.x-k.x+rearShoulder.x, dz=a.z-k.z+rearShoulder.z, d2=dx*dx+dz*dz;
  if (d2<3.2**2 || d2>18**2 || dz<.55*Math.sqrt(d2)) return false;
  const from=supportMuzzle(k,{},a), to={x:a.x,y:k.kind==='gas' ? 1.45 : k.targetY,z:a.z};
  if (!clearPath(s,from,to)) return false;
  return k.kind==='gas' || (!pressBetween(s,from,to) &&
    sweep(s,from,to,roundRadius,patrolAuthor)?.target===id);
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

const pushing=a=>a.surge>0 || a.closing && a.challenge;

function warn(s,k,other,advancing) {
  if (k.kind==='gas' && s.duel.light.phase!=='idle') return;
  let best=Infinity;
  function consider(i,cover=false) {
    // The second tandem pair must honour targets already assigned to
    // either crew in the first pair, even across the centre line.
    for (const unit of s.session.field.supportKarts) {
      if (unit!==k && !unit.disabled && !unit.charred && !unit.fire && unit.targetId===i) return;
    }
    const a=exposed(s,i);
    if (!a) return;
    const distance=(a.x-k.x+rearShoulder.x)**2+(a.z-k.z+rearShoulder.z)**2;
    if (distance>=best || !visible(s,k,i,a)) return;
    if (k.kind==='gas' && !clearLanding(s,a.x,a.z)) return;
    // When either passenger could respond, leave the right flank to
    // the closer kart. Never assign the same person to both at once.
    if (k.kind==='gas' && !other.disabled && !other.fire && !other.charred &&
        !other.cooldown && other.targetId===null && (!cover || pushing(a)) &&
        (a.x-other.x+rearShoulder.x)**2+(a.z-other.z+rearShoulder.z)**2<distance &&
        visible(s,other,i,a)) return;
    best=distance;
    k.targetId=i;
    k.targetX=a.x;
    k.targetZ=a.z;
  }
  // Resolve confirmed contacts first, even if a nearer throwing animation
  // is still playing. Retain the old visibility and physical sweep tests.
  if (s.session.config?.career) for (const e of s.duel.effects) {
    if (witnessedAttack(s,e)) consider(e.author);
  }
  if (k.targetId===null) for (let i=-1;i<s.duel.actors.length;i++) {
    if (attacking(s,i)) consider(i);
  }
  // A moving line can cover its front. Rubber rounds require an active
  // challenge, and neither crew singles out a passive player.
  if (advancing && k.targetId===null) for (const a of s.duel.actors) {
    if (a.faction==='marcher' && !a.retreating && !a.pole && !a.aiding && !a.receiving &&
        (pushing(a) || k.kind==='gas' && a.chanting)) consider(a.id,true);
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

// Presentation only. Look down the remaining *actual* segment, with the
// same shield, scenery and press checks as flight(). Do not guide a missed
// shot, issue damage or slow an attack that is heading toward another actor.
export function rubberFocus(s,r) {
  if (!r.active || !(r.life>0) || !s.session.config?.career ||
      s.session.guard || !exposed(s,-1)) return null;
  const end={x:r.x+r.vx*r.life,y:r.y+r.vy*r.life,z:r.z+r.vz*r.life};
  const hit=sweep(s,r,end,roundRadius,patrolAuthor);
  if (hit?.target!==-1 || hit.material!=='body' || pressBetween(s,r,hit)) return null;
  const district=s.tour.district;
  for (const side of [1.65,-1.65]) {
    // Track the real round from release. A constant lens offset keeps it
    // legible in portrait without moving it or scaling up the collision mesh.
    const eye={x:r.x-.94*hit.dx+side*hit.dz, y:r.y+.58,
      z:r.z-.94*hit.dz-side*hit.dx};
    if (clearPath(s,eye,hit) && clearPath(s,eye,r))
      return {eye:toWorld(district,eye),point:toWorld(district,r),remaining:r.life,impactUntil:0};
  }
  return null;
}

function rest(k) {
  k.phase='cooldown';
  k.targetId=null;
  k.round.active=false;
  if (!k.round.focus?.impactUntil) k.round.focus=null;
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
    from.focus=rubberFocus(s,from);
    k.cooldown=6;
  }
  if (s.session.config?.career) {
    // Only a launched shot sounds. Replace the generic capsule cue so
    // gas and rubber each spend exactly one voice at the real muzzle.
    const {sounds,light}=s.duel;
    if (k.kind==='gas') light.chime=null;
    if (sounds.length>=24) sounds.shift();
    sounds.push({kind:'quadLaunch',result:'chime',material:'',x:from.x,z:from.z});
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
    const hit=sweep(s,r,next,roundRadius,patrolAuthor);
    if (pressBetween(s,r,hit ?? next)) r.active=false;
    else if (hit) {
      if (r.focus && hit.target===-1 && hit.material==='body' && !s.session.guard) {
        // Keep the real round at the swept point for one display beat,
        // independently of its inactive collision state.
        r.x=hit.x; r.y=hit.y; r.z=hit.z;
        r.focus.point=toWorld(s.tour.district,r);
        r.focus.impactUntil=s.elapsed+.055;
      }
      patrolImpact(s,hit,'rubber');
      r.active=false;
    } else {
      Object.assign(r,next);
      r.life-=step;
      if (r.life<1e-8) r.active=false;
    }
  }
  if (!r.focus?.impactUntil) r.focus=rubberFocus(s,r);
  if (!r.active && k.age>=.43) rest(k);
}

// Build once. Career can render the opening before the player enters it.
// A broken quad or a vacated saddle must never get a new crew on re-entry.
export function assignPatrolKarts(s,goal,junction) {
  const {crowd,field}=s.session;
  if (!field.supportKarts) {
    const units=field.supportKarts=createSupportKarts(goal,junction,!!s.session.config?.pyramidStart);
    let seat=0;
    for (const a of crowd.agents) if (a.mounted) units[Math.floor(seat++/2)].riders.push(a.id);
  }
  return field.supportKarts;
}

function patrol(s,dt) {
  const {crowd,director,camera}=s.session;
  let rear=Infinity;
  for (const a of crowd.agents) {
    // A side post is part of this rank. A visitor walking to a separate
    // reserve vehicle or an officer on a run must not steer both karts.
    if (a.unit==='fnsh' && !a.hidden && !a.boarding && !a.knockedOut && !a.limping && !a.evac &&
        a.visible!==false && !a.rush && !s.trucks[a.bayIndex]?.reserveUnit && !a.duel.withdraw)
      rear=Math.min(rear,a.z+Math.min(0,a.vz||0)*.45);
  }
  // At the corner both karts stay behind the two fixed posts. Following
  // a moving row here would drive the right kart across the side exit.
  const junction=s.tour.district===toptaniIndex;
  const post=junction ? -57.8 : director.focus.z-5.5;
  const goal=Math.max(-69,Math.min(post,rear-2.75));
  const units=assignPatrolKarts(s,goal,junction);
  const hold=!Number.isFinite(rear) || crowd.line?.time>0 || supportWithdrawing(s) ||
    s.contact.risk || s.contact.respite ||
    director.event==='calm' || director.event==='disperse' ||
    camera.kind==='spectator' || camera.kind==='overview';
  for (let index=0;index<units.length;index++) {
    const k=units[index];
    const focus=k.round.focus;
    if (focus && (k.disabled || k.charred || k.fire || !k.round.active &&
        (!focus.impactUntil || s.elapsed>=focus.impactUntil))) k.round.focus=null;
    if (k.disabled || k.charred || k.fire) continue;
    k.cooldown=Math.max(0,k.cooldown-dt);
    // Stop aiming to make room for a rank moving back. Do not fire
    // through the formation from a stranded kart or chase a lost rank.
    const outOfLine=k.z>rear-1.65;
    if ((hold && (k.phase==='aim' || k.phase==='flight')) || (outOfLine && k.phase==='aim')) rest(k);
    drive(s,k,Number.isFinite(rear) ? goal : k.z,dt);
    if (hold) continue;
    if (k.phase==='flight') { flight(s,k,dt); continue; }
    if (k.cooldown>0 || outOfLine) continue;
    if (k.phase!=='aim') {
      k.phase='idle';
      warn(s,k,units[index^1],supportAdvancing(s));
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
  const stop=shuttleStop(s.trucks,s.tour.district);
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
