import { clearPath, sweep } from './arcadePhysics.mjs';
import { exposed, patrolAuthor, patrolImpact, pressBetween } from './patrolImpact.mjs';
import { supportAdvancing, supportWithdrawing, witnessedAttack } from './supportResponse.mjs';
import { recentIncident } from './waveCue.mjs';
import { gloveFiltersMist, hasBonus, mistFactor } from './gear.mjs';
import { unavailableOfficer } from './evacuation.mjs';

// This optional arcade event shares the clock with the three gold bonuses.
// Use the meeting point or a witnessed launch patch, never a predicted position.
export const capsuleRestY = .22;
export const capsuleRadius = .12;
export const mistRadius = 2;
export const mistLifetime = 7;
export const signalDuration = .78;
export const arrivalDuration = 1.65;
const idleDuration = 9 - signalDuration;
const handTime=.34, returnTime=.8;
function smooth(t) {
  t=Math.min(1,Math.max(0,t));
  return t*t*(3-2*t);
}

export function startLight() {
  return {
    phase:'idle', source:'drone', nextSource:'drone', emitter:-1, emitterId:-1, age:0, x:0,y:0,z:0,
    fromX:0,fromY:0,fromZ:0,toX:0,toZ:0, cloudAge:0,
    response: /** @type {{x:number,z:number,time:number}|null} */ (null),
    reflected:false, spent:false, payload:'single', axisX:1, axisZ:0,
    vents: /** @type {{side:number,x:number,y:number,z:number,blocked:boolean}[]} */ ([]),
    drop: /** @type {{age:number,end:number,x:number,y:number,z:number}|null} */ (null),
    chime: /** @type {{kind:string,x:number,z:number}|null} */ (null)
  };
}

// Blending uses the same simulation age as the light. NPC IDs are local to
// the current gathering. Turi has his own sentinel, never a roster index.
export function starGesture(l,id) {
  if (!l) return 0;
  if (id===-1) {
    if (l.phase==='held') return smooth(l.age/.18);
    return l.phase==='return' ? 1-smooth(l.age/.35) : 0;
  }
  if (id!==l.emitterId || l.source!=='fnsh') return 0;
  if (l.phase==='signal') return smooth(l.age/(signalDuration*.85));
  return l.phase==='arrive' ? 1-smooth(l.age/.45) : 0;
}

function near(s,l) {
  const p=s.player;
  return Math.hypot(p.x-l.x,p.z-l.z)<mistRadius &&
    clearPath(s,{x:p.x,y:1.12,z:p.z},l);
}
export function inMist(s) {
  const l=s.duel.light;
  return !s.tour?.walking && s.session.camera.kind!=='spectator' && l.phase==='cloud' && near(s,l);
}
function catchable(l) {
  return l.phase==='cloud' || l.phase==='arrive' && l.age>=arrivalDuration-.48 && l.y<=2.25;
}
export function lightPrompt(s) {
  const l=s.duel.light;
  if (s.session.config?.career || !s.starMist?.glove.taken || s.tour?.walking || s.session.item.phase==='passing' ||
      s.session.camera.kind==='spectator') return '';
  if (l.phase==='held') return 'Lësho kapsulën';
  if (!catchable(l) || !near(s,l)) return '';
  return l.phase==='arrive' ? 'Kap kapsulën' : 'Merr kapsulën';
}

// The card replaces the normal star hint only during a timed event. The
// arrow follows the light, including while it is outside a portrait view.
export function lightReadings(s) {
  const l=s.duel.light, view=s.session?.camera;
  if (!view || l.phase==='idle' || s.tour?.walking || view.kind==='spectator') return null;
  const held=l.phase==='held', sent=l.phase==='return';
  const incoming=l.phase==='signal' || l.phase==='arrive';
  const dx=l.x-s.player.x, forward=s.player.z-l.z;
  const time=incoming ? (l.drop?.end ?? arrivalDuration)-l.age+(l.phase==='signal'?signalDuration:0) :
    sent ? returnTime-l.age : mistLifetime-l.age;
  return {
    source:l.source==='drone' ? 'Dron' : 'FNSH', phase:l.phase,
    heading:held ? 0 : Math.atan2(dx,forward)-view.yaw,
    metres:Math.ceil(Math.hypot(dx,forward)), seconds:Math.max(0,Math.ceil(time)),
    progress:Math.max(0,Math.min(1,time/(incoming ? arrivalDuration+signalDuration : sent ? returnTime : mistLifetime))),
    glove:!!s.starMist?.glove.taken
  };
}
function startArc(l,source,target,phase) {
  l.fromX=source.x; l.fromY=source.y; l.fromZ=source.z;
  l.toX=target.x; l.toZ=target.z;
  l.phase=phase; l.age=0; l.drop=null;
  l.payload='single';
  l.vents.length=0;
}

// The kart passenger has already given a visible warning. From this
// point the existing capsule, glove and exposure clock own the event.
export function launchKartMist(l,from,landing) {
  if (l.phase!=='idle') return false;
  l.response=null;
  l.nextSource=l.source;
  l.source='kart';
  l.emitter=l.emitterId=-1;
  l.x=from.x; l.y=from.y; l.z=from.z;
  startArc(l,from,landing,'arrive');
  l.chime={kind:'starCrown',x:l.x,z:l.z};
  return true;
}

export function kartMistPitch(range) {
  return Math.max(.12,Math.min(.43,Math.atan2(3.4,range)));
}

// Sample the wake from this same curve. A drone light detaches underneath,
// drifts across and slows near its ring. The violet cue blooms above the
// raised hands, then floats down to the same circle.
export function sampleLight(l, age, out) {
  // Keep the original arc for the wake behind the contact point. After
  // impact the canister loses forward momentum and drops to the pavement.
  const drop=l.drop;
  if ((l.phase==='arrive' || l.phase==='return') && drop && age>=drop.age) {
    const u=Math.min(1,(age-drop.age)/(drop.end-drop.age));
    out.x=drop.x; out.z=drop.z;
    out.y=drop.y+(capsuleRestY-drop.y)*u*u;
    return u;
  }
  const t=Math.min(1,Math.max(0,age)/(l.phase==='return' ? returnTime : arrivalDuration));
  if (l.source==='kart' && l.phase==='arrive') {
    const dx=l.toX-l.fromX, dz=l.toZ-l.fromZ;
    const range=Math.hypot(dx,dz);
    // The tangent at departure matches the passenger's launcher. The
    // same curve drives the shell, the trail and the obstruction test.
    const rise=range*Math.tan(kartMistPitch(range));
    out.x=l.fromX+dx*t;
    out.z=l.fromZ+dz*t;
    out.y=l.fromY+(capsuleRestY-l.fromY)*t*t+rise*t*(1-t);
    return t;
  }
  const drift=smooth(t);
  out.x=l.fromX+(l.toX-l.fromX)*drift;
  out.z=l.fromZ+(l.toZ-l.fromZ)*drift;
  const lift=l.phase==='return' ? 1.55 : l.source==='drone' ? 0 : 1.34;
  out.y=l.fromY+((l.phase==='return' && !l.reflected ? .78 : capsuleRestY)-l.fromY)*drift+Math.sin(t*Math.PI)*lift;
  return t;
}

// One catchable core, one exposure radius and one clock. The side caps
// separate from that same origin but do not multiply impact damage.
// Their transverse axis belongs to the street, not the camera.
function releaseSmoke(l) {
  const x=l.fromZ-l.toZ, z=l.toX-l.fromX;
  const length=Math.hypot(x,z);
  l.axisX=length ? x/length : 1;
  l.axisZ=length ? z/length : 0;
  if (l.source==='fnsh') {
    l.payload='grenade';
    return;
  }
  l.payload='triple';
  for (const side of [-1,1]) {
    l.vents.push({side,x:l.fromX,y:l.fromY,z:l.fromZ,blocked:false});
  }
}

export function ventSpread(l,age) {
  // Freeze the separation if the central shell hits a character early.
  const t=Math.min(l.drop?.age ?? arrivalDuration,age);
  return 1.24*smooth(t/.78);
}

function advanceVents(s,l,dt,gloved) {
  if (!l.vents.length) return;
  const end=Math.min(l.age,l.drop?.end ?? arrivalDuration);
  const next={x:0,y:0,z:0};
  // Match the core's substeps on a slow frame. A wall or the camera crew
  // can obscure just one cap without cancelling the remainder of the volley.
  for (const cap of l.vents) {
    let t=Math.max(0,l.age-dt);
    while (!cap.blocked && t<end) {
      t=Math.min(end,t+.05);
      sampleLight(l,t,next);
      const r=ventSpread(l,t)*cap.side;
      next.x+=l.axisX*r;
      next.z+=l.axisZ*r;
      if (sweep(s,cap,next,capsuleRadius,null) || pressBetween(s,cap,next)) {
        cap.blocked=true;
        break;
      }
      cap.x=next.x; cap.y=next.y; cap.z=next.z;
      if (gloved && !l.drop && catchCapsule(s,l,cap)) return;
    }
  }
}

function endLight(l) {
  l.reflected=l.spent=false;
  l.cloudAge=0;
  l.response=null;
  l.payload='single';
  l.vents.length=0;
  l.phase='idle';
  l.age=0;
  l.emitter=l.emitterId=-1;
  l.chime=l.drop=null;
  l.source=l.source==='kart' ? l.nextSource : l.source==='drone'?'fnsh':'drone';
}

export function cancelDroneSignal(l) {
  if (l?.source==='drone' && l.phase==='signal') endLight(l);
}

const available = (s,a) => a.unit==='fnsh' && !a.extinguishing && !unavailableOfficer(a) && !a.fallingBack && !a.hidden && a.visible!==false && !a.dispersing &&
  !a.paired && !a.held && !a.duel.painted && !a.duel.fall && !a.duel.stun &&
  !a.duel.withdraw && !a.duel.action && !a.duel.reach && !a.duel.guard && !a.duel.panelHit &&
  !a.duel.brain?.ward?.active && a.id!==s.contact.ownerId && a.id!==s.contact.attendingId &&
  a.id!==s.contact.replyId && a.id!==s.contact.releasedId && a.state!=='recover' && a.state!=='stumble';

function choosePresenter(s) {
  const {actors}=s.duel, {yaw}=s.session.camera;
  let best=Infinity, index=-1;
  for (let i=0;i<actors.length;i++) {
    const a=actors[i];
    if (!available(s,a) || a.bayIndex>=0) continue;
    const dx=a.x-s.player.x, dz=s.player.z-a.z;
    const angle=Math.atan2(dx,dz)-yaw;
    const score=Math.hypot(dx,dz)+12*(1-Math.cos(angle));
    if (score<best && clearPath(s,{x:s.player.x,y:1.6,z:s.player.z},{x:a.x,y:1.95,z:a.z})) {
      best=score; index=i;
    }
  }
  return index;
}

function carry(s,l) {
  const yaw=s.session.camera.yaw, first=s.session.camera.kind==='first';
  const mix=smooth(l.age/.18);
  // The first-person glove stays inside the narrower portrait lens.
  const reach=first ? .78 : .54, side=first ? .14 : .37;
  const x=s.player.x+reach*Math.sin(yaw)+side*Math.cos(yaw);
  const z=s.player.z-reach*Math.cos(yaw)+side*Math.sin(yaw);
  l.x=l.fromX+(x-l.fromX)*mix;
  l.z=l.fromZ+(z-l.fromZ)*mix;
  l.y=l.fromY+((first ? 1.41+.6*Math.sin(s.session.camera.pitch) : 1.12)-l.fromY)*mix;
}

// The selected kit can stay equipped while idle. A committed gesture,
// custody or rescue owns both hands until the actor is free again.
function freeGlove(s) {
  const {camera,item,field,config}=s.session, p=s.duel.player;
  return config?.career && s.starMist?.glove.taken && !s.duel.practice &&
    camera.kind!=='spectator' && camera.kind!=='overview' && item.phase!=='passing' &&
    !s.player.custodyPose && !s.player.held && !s.player.boarding && !field?.player.rescue &&
    !s.contact.risk && !s.contact.surrenderTime && !s.stagger && s.slip.age<0 &&
    !p.action && !p.guard && !s.session.guard && !p.reach && !p.stun && !p.fall && !p.dash &&
    !s.art && s.cheer.age<0;
}

// The side caps share the core's one payload and exposure timer. Latch
// the actual intercepted point before moving it into the existing grip.
function catchCapsule(s,l,point) {
  const {x,y,z}=point, p=s.player;
  if (l.reflected || y>2.1 || y<0 || (x-p.x)**2+(z-p.z)**2>1.04**2 ||
      !clearPath(s,{x:p.x,y:1.18,z:p.z},point)) return false;
  l.spent=l.phase==='cloud';
  l.cloudAge=l.spent ? l.age : 0;
  l.reflected=true;
  l.x=l.fromX=x; l.y=l.fromY=y; l.z=l.fromZ=z;
  l.phase='held'; l.age=0;
  l.drop=null;
  l.vents.length=0;
  s.events.push('pickup');
  return true;
}

function returnPoint(s,l) {
  if (supportWithdrawing(s)) return;
  let target, best=24**2;
  for (const a of s.duel.actors) {
    if (a.unit!=='fnsh' || a.hidden || a.visible===false || a.held || a.paired ||
        a.fallingBack || a.extinguishing || a.duel.fall || unavailableOfficer(a)) continue;
    const dx=a.x-l.x,dz=a.z-l.z,d2=dx*dx+dz*dz;
    if (d2>=best || d2<.1 || !clearPath(s,l,{x:a.x,y:1.2,z:a.z})) continue;
    const scale=Math.min(1,8/Math.sqrt(d2));
    best=d2;
    target={x:l.x+dx*scale,z:l.z+dz*scale};
  }
  return target;
}

function dropAt(l,age,{x,y,z}) {
  l.drop={age,end:age+Math.max(.08,Math.sqrt(Math.max(0,y-capsuleRestY)*.115)),x,y,z};
}

function autoReturn(s,l) {
  // Interruptions put the shell down where the hand last held it. Never
  // snap it across a wall, into a transfer vehicle or to a new player pose.
  const prev={x:l.x,y:l.y,z:l.z};
  let holding=freeGlove(s);
  if (holding) {
    carry(s,l);
    holding=(l.x-prev.x)**2+(l.z-prev.z)**2<1.3**2 && clearPath(s,prev,l);
    if (!holding) Object.assign(l,prev);
  }
  if (holding && l.age<handTime) return;
  const target=holding && returnPoint(s,l);
  const payload=l.payload;
  startArc(l,l,target || l,'return');
  l.payload=payload;
  if (target) s.events.push('rally');
  else dropAt(l,0,l);
}

// The fixed clock normally advances one short chord. Subdivide long
// updates as well so a brief crossing or a thin panel cannot be skipped.
// Returns land on first contact and cannot debit another patrol impact.
function traceFlight(s,l,dt,gloved) {
  if (l.drop || !l.age) return true;
  const returning=l.phase==='return';
  const end=Math.min(returning ? returnTime : arrivalDuration,l.age);
  let age=Math.max(0,l.age-dt);
  const prev={x:l.x,y:l.y,z:l.z};
  sampleLight(l,age,prev);
  while (age<end) {
    const next=Math.min(end,age+.05);
    sampleLight(l,next,l);
    const hit=sweep(s,prev,l,capsuleRadius,returning ? -1 : patrolAuthor);
    if (pressBetween(s,prev,hit ?? l)) {
      if (!returning) return false;
      dropAt(l,age,prev);
      break;
    }
    if (gloved && (!hit || hit.target===-1) && catchCapsule(s,l,hit ?? l)) return true;
    if (hit) {
      if (!returning && hit.target===null) return false;
      dropAt(l,age+(next-age)*hit.t,hit);
      if (!returning) patrolImpact(s,hit,'canister');
      break;
    }
    prev.x=l.x; prev.y=l.y; prev.z=l.z;
    age=next;
  }
  return true;
}

// Keep only the newest confirmed launch patch until the chamber is ready.
// A moving thrower can leave that patch during the warning or descent.
function readAttackPatch(s,l) {
  const drone=s.duel.drone;
  if (!drone.active || drone.painted || s.contact.risk || s.contact.respite ||
      s.session.camera.kind==='spectator' || s.session.camera.kind==='overview' ||
      s.session.director.event==='disperse') {
    l.response=null;
    return;
  }
  if (l.response && s.elapsed-l.response.time>4) l.response=null;
  const events=s.duel.effects;
  for (let i=events.length-1;i>=0;i--) {
    const e=events[i];
    if (!witnessedAttack(s,e)) continue;
    const time=e.time ?? s.elapsed-e.age;
    if (l.response && time<=l.response.time) break;
    const actor=exposed(s,e.author);
    if (!actor) continue;
    const {x,z}=e.attackOrigin ?? actor;
    l.response={x,z,time};
    break;
  }
}

export function stepLight(s,input,dt) {
  if (!(dt>0) || !Number.isFinite(dt) || s.paused || s.outcome || s.tour?.walking) return input;
  const l=s.duel.light;
  const {camera,director,item}=s.session;
  l.age+=dt;
  if (supportWithdrawing(s)) {
    if (l.phase==='signal' || l.phase==='arrive') endLight(l);
    if (l.phase==='idle') {
      l.age=0;
      l.response=null;
      return input;
    }
  }
  const opening=l.phase==='idle';
  if (opening) {
    // A witnessed exchange shortens the quiet interval. Leave the full
    // visible warning, arc, catch and return windows on the regular clock.
    if (s.session.config?.career) readAttackPatch(s,l);
    if (l.age>=2.5 && l.age<idleDuration-1.25 &&
        (l.response || recentIncident(s) || supportAdvancing(s))) l.age=idleDuration-1.25;
    if (l.age<idleDuration) return input;
    // A crew already signalling gas owns this same payload.
    if (director.event==='disperse' || camera.kind==='spectator' ||
        s.session.config?.career && s.session.field.supportKarts?.some(k=>k.kind==='gas' && k.phase==='aim' && !k.disabled && !k.fire && !k.charred)) {
      l.age=idleDuration;
      return input;
    }
    l.age-=idleDuration;
    if (!s.duel.drone.active || s.duel.drone.painted) l.source='fnsh';
    else if (l.response) l.source='drone';
    l.emitter=l.source==='drone' ? -1 : choosePresenter(s);
    l.emitterId=s.duel.actors[l.emitter]?.id ?? -1;
    l.phase='signal';
  }
  if (l.phase==='signal') {
    const drone=l.source==='drone';
    const source=drone ? s.duel.drone : s.duel.actors[l.emitter];
    if (!source || (drone ? !source.active || source.painted :
        !available(s,source) || source.id!==l.emitterId) ||
        director.event==='disperse' || camera.kind==='spectator') {
      endLight(l);
      return input;
    }
    l.x=source.x;
    l.y=drone ? source.y-.48-.18*smooth(l.age/signalDuration) : 1.6+.54*starGesture(l,source.id);
    l.z=source.z;
    if (opening) l.chime={kind:drone?'starDrone':'starCrown',x:l.x,z:l.z};
    if (l.age+1e-8<signalDuration) return input;
    startArc(l,l,l.response ?? director.focus,'arrive');
    l.response=null;
  }
  // A grounded capsule keeps its original expiry even while carried.
  if (l.spent && (l.phase==='held' || l.phase==='return')) {
    l.cloudAge+=dt;
    if (l.cloudAge>=mistLifetime) { endLight(l); return input; }
  }
  if (l.phase==='held' && l.reflected) {
    autoReturn(s,l);
    return input;
  }
  // Finish an arrival before considering an input on the boundary tick.
  if (l.phase==='arrive' || l.phase==='return' && l.reflected) {
    const incoming=l.phase==='arrive', gloved=incoming && freeGlove(s);
    if (incoming && s.session.config?.career && l.payload==='single') releaseSmoke(l);
    if ((incoming && l.source==='kart' && s.session.crowd.line?.time>0) || !traceFlight(s,l,dt,gloved)) {
      endLight(l);
      return input;
    }
    if (l.phase==='held') return input;
    if (incoming) advanceVents(s,l,dt,gloved);
    if (l.phase==='held') return input;
    if (sampleLight(l,l.age,l)===1) {
      l.phase='cloud'; l.age=l.spent ? l.cloudAge : 0;
      // MarchAudio consumes one impact even after a grounded pickup.
      if (!l.spent) l.chime={kind:l.payload==='grenade' || l.payload==='triple' ? 'flare' : 'starCloud',x:l.x,z:l.z};
    }
  }
  if (l.phase==='cloud' && !l.reflected && l.age<mistLifetime-handTime-returnTime && freeGlove(s)) {
    for (const cap of l.vents) if (!cap.blocked && catchCapsule(s,l,cap)) return input;
    if (catchCapsule(s,l,l)) return input;
  }
  const p=s.duel.player;
  const stopped=s.stagger || p.stun || p.fall || p.action || p.selected || s.art || s.cheer.age>=0;
  const use=input.use && lightPrompt(s);
  if (use && !stopped) {
    if (l.phase==='held') {
      startArc(l,l,{x:l.x+Math.sin(camera.yaw)*7,z:l.z-Math.cos(camera.yaw)*7},'return');
      s.boost+=2;
      s.events.push('rally');
    } else {
      if (item.phase==='equipped') { item.phase='packed'; item.poseAge=-1; }
      l.cloudAge=l.phase==='cloud' ? l.age : 0;
      l.fromX=l.x; l.fromY=l.y; l.fromZ=l.z;
      l.phase='held'; l.age=0;
      l.payload='single';
      l.vents.length=0;
      s.events.push('pickup');
    }
  }
  if (l.phase==='held') {
    carry(s,l);
    if (stopped || camera.kind==='spectator') {
      // A kit change puts the star down. Never restart the seven second
      // window by repeatedly swapping items.
      l.phase='cloud';
      l.age+=l.cloudAge;
      l.x=s.player.x; l.y=capsuleRestY; l.z=s.player.z;
    } else if (l.age>=mistLifetime) endLight(l);
  }
  if (l.phase==='cloud') {
    if (!gloveFiltersMist(s) && inMist(s)) {
      const exposure=s.session.config?.career && hasBonus(s.equipped,'mask') ? mistFactor : 1;
      s.stamina=Math.max(0,s.stamina-dt*7*exposure);
    }
    if (l.age>=mistLifetime) endLight(l);
  } else if (l.phase==='return' && !l.reflected && sampleLight(l,l.age,l)===1) endLight(l);
  return use ? {...input,use:false} : input;
}
