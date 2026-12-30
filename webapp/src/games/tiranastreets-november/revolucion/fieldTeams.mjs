import { rescueLabel, rescueService, resetRescues } from './fieldRescue.mjs';
import { assist, createCondition, tickCondition } from './recovery.mjs';
import { dressFront } from './crowdRhythm.mjs';
import { clearPath } from './arcadePhysics.mjs';
import { blurFactor, gloveFiltersMist, hasBonus, mistFactor } from './gear.mjs';
import { inMist, mistRadius } from './mistLight.mjs';
import { createPress, stepPress } from './newsroom.mjs';

// Patient keys are local to this gathering. Zero and above are existing
// marcher IDs, -1 is the player and -2..-4 are the three camera operators.
export const noPatient=-5;
const visitTime=1.2;
export function careState() {
  return {injury:0, eyeSting:0, help:0, assigned:-1, immune:0, exposure:0, eyesExposed:false,
    rescue:'', incident:'', rescueAge:0};
}
export function volunteerState() {
  return {...careState(), supplies:{mask:false,goggles:false}, condition:createCondition(), helper:false, aiding:0, patient:noPatient, slipAge:-1,
    divert:0, helpingGoal:{x:0,z:0}, assistYaw:0, seenFall:false, receiving:false, careRest:0};
}
export function createField(crowd) {
  const marchers=crowd.agents.filter(a=>a.side>0);
  const helpers=[];
  // Preserve the live crowd budget, IDs, seeds and the front of the march.
  for (const fraction of (marchers.length>55 ? [.38,.57,.76,.92] : marchers.length>30 ? [.44,.66,.86] : [.52,.83])) {
    const a=marchers[Math.floor(fraction*marchers.length)];
    a.helper=true;
    helpers.push(a.id);
  }
  dressFront(crowd);
  return { ...rescueService(), kart: /** @type {ReturnType<typeof import('./supportKart.mjs').createSupportKart>|undefined} */ (undefined),
    supportKarts: /** @type {ReturnType<typeof import('./supportKart.mjs').createSupportKarts>|undefined} */ (undefined),
    helpers, press:createPress(), assisted:0, awarded:0, mobile:false,
    player:{...careState(), x:0,z:0, seenFall:false, incidentX:0, incidentZ:0, retreat:false}};
}

function release(h,p) {
  if (p && p.assigned===h.id) {
    p.assigned=-1;
    p.help=0;
    if (p.side>0) p.receiving=false;
  }
  h.patient=noPatient;
  h.aiding=0;
}

export function resetField(field,crowd) {
  if (!field) return;
  resetRescues(field,crowd);
  // Discard active cues and projectiles when leaving this district.
  for (const k of field.supportKarts ?? []) {
    k.phase='idle';
    k.targetId=null;
    k.speed=k.aim=k.age=k.recoil=0;
    k.round.active=false;
    k.round.focus=null;
  }
  for (const a of crowd.agents) {
    a.aiding=a.divert=0;
    a.eyesExposed=false;
    a.exposure=0;
    a.patient=noPatient;
    a.assigned=-1;
    a.help=0;
    a.receiving=false;
    a.careRest=0;
    if (a.side>0) {
      a.companion=a.supportFor=-1;
      a.together=0;
    }
  }
  for (const p of field.press.crew) {
    p.assigned=-1;
    p.injury=p.help=p.stagger=p.rest=p.wet=0;
    p.slipAge=-1;
    p.condition=createCondition();
  }
  Object.assign(field.player,careState(),{retreat:false,seenFall:false,condition:undefined});
  field.awarded=0;
  field.mobile=false;
}

const squareDistance=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
export const eligible=p=>p && !p.hidden && p.visible!==false && !p.held && !p.paired &&
  !p.helper && (!p.rescue || p.rescue==='down') && !p.duel?.action && (p.injury>0 || p.eyeSting>0 || p.condition?.remaining>0);

function recover(p,dt) {
  p.immune=Math.max(0,p.immune-dt);
  p.eyeSting=Math.max(0,p.eyeSting-dt);
  p.injury=Math.max(0,p.injury-dt);
}

function sampleEyes(p,cloud,s,dt,rate,player=false) {
  if (cloud.phase!=='cloud') { p.exposure=0; p.eyesExposed=false; return; }
  if (p.immune || p.helper || p.eyeSting || p.eyesExposed || p.rescue) return;
  const near=player ? inMist(s) : squareDistance(p,cloud)<mistRadius**2 && clearPath(s,p,cloud);
  p.exposure=Math.max(0,p.exposure+(near ? rate : -1)*dt);
  if (p.exposure>.35) {
    p.eyesExposed=true;
    p.eyeSting=5.4*(p.supplies?.goggles ? blurFactor : 1);
    p.exposure=0;
  }
}

export function patient(s,key) {
  const field=s.session.field;
  return key===-1 ? field.player : key<0 ? field.press.crew[-key-2] : s.session.crowd.agents[key];
}

const available=h=>h.patient===noPatient && canVolunteer(h);
function canVolunteer(h) {
  return !h.held && !h.paired && !h.injury && h.slipAge<0 && h.state!=='stumble' &&
    h.state!=='recover' && !h.duel?.fall && !h.duel?.stun && !h.divert && !h.hidden &&
    h.visible!==false && !h.duel?.action;
}

// Compare the whole team at once, not whichever helper gets a turn first.
// There are at most four volunteers. Reconsider only unreserved patients
// every six ticks, preserving any existing continuous treatment.
function dispatch(s,individual=-1) {
  const {crowd,field}=s.session;
  let key, worker, best;
  function consider(p,id) {
    if (!eligible(p) || p.assigned!==-1) return;
    for (const number of field.helpers) {
      const h=crowd.agents[number];
      if (individual>=0 && number!==individual) continue;
      if (!available(h) || Math.abs((h.level??0)-(p.level??0))>.35) continue;
      const d2=squareDistance(h,p);
      const score=d2-(p.rescue ? 450 : 0)-(id===-1?180:p.injury?8:0);
      if (d2>20*20 || score>=best || !clearPath(s,h,p)) continue;
      worker=h;
      best=score;
      key=id;
    }
  }
  for (let pass=0;pass<field.helpers.length;pass++) {
    worker=undefined;
    best=Infinity;
    consider(field.player,-1);
    for (const a of crowd.agents) if (a.side>0) consider(a,a.id);
    for (let i=0;i<field.press.crew.length;i++) consider(field.press.crew[i],-2-i);
    if (!worker) break;
    worker.patient=key;
    patient(s,key).assigned=worker.id;
    if (individual>=0) return;
  }
}

function help(s,h,dt) {
  const field=s.session.field;
  let p=patient(s,h.patient);
  if (!canVolunteer(h)) {
    release(h,p);
    return;
  }
  if (p && (!eligible(p) || p.assigned!==h.id || squareDistance(h,p)>22**2 ||
      Math.abs((h.level??0)-(p.level??0))>.35 || !clearPath(s,h,p))) {
    release(h,p);
    p=undefined;
  }
  // During a moving wave each volunteer checks their own immediate route
  // on a staggered tick, maintaining support without stopping the march.
  if (!p && field.mobile && (s.session.crowd.tick+h.id)%6===0) {
    dispatch(s,h.id);
    p=patient(s,h.patient);
  }
  if (!p) return;
  const dx=h.x-p.x,dz=h.z-p.z,d=Math.hypot(dx,dz);
  const reach=p.rescue ? .76 : .91;
  h.helpingGoal.x=p.x+dx*reach/(d||1);
  h.helpingGoal.z=p.z+dz*reach/(d||1);
  h.assistYaw=Math.atan2(dx,dz);
  h.chanting=h.closing=false;
  h.surge=0;
  const helpingPlayer=h.patient===-1;
  // A volunteer only asks a walker to stop on the last few steps. Turi and
  // press staff retain their own controls. Urgent movement interrupts care.
  const collapsed=p.rescue==='down';
  const stable=collapsed ? p.rescueAge>=.5 : !(p.slipAge>=0) && !p.duel?.fall && !p.duel?.stun &&
    !p.divert && p.state!=='stumble' && p.state!=='recover';
  if (p.side>0) {
    p.receiving=!field.mobile && stable && d<1.4;
    if (p.receiving) p.assistYaw=Math.atan2(-dx,-dz);
  }
  const ready=d<1.4 && stable &&
    (collapsed || !helpingPlayer || (s.slip.age<0 && !s.contact.risk && !field.player.retreat &&
      Math.hypot(s.player.vx,s.player.vz)<1.45 && !s.duel.player.fall));
  h.aiding=Math.min(1,Math.max(0,h.aiding+(ready ? 5 : -7)*dt));
  // Stay together briefly. Walking away breaks the continuous assist.
  p.help=ready ? p.help+dt : 0;
  if (p.help<visitTime) return;
  if (collapsed) p.rescue='waiting';
  else p.injury=0;
  p.eyeSting=0;
  assist(s,p,helpingPlayer);
  p.immune=4;
  field.assisted++;
  if (helpingPlayer) {
    s.resolve=Math.min(100,s.resolve+12);
    s.stamina=Math.min(100,s.stamina+22);
    s.blur=0;
    field.awarded=2;
    s.events.push('pickup');
  } else if (p.side>0) {
    p.stamina=Math.min(100,p.stamina+18);
    p.morale=Math.min(100,p.morale+12);
    if (!field.mobile) p.careRest=1.15;
  }
  release(h,p);
}

// A warning precedes the moving water patch. Reaction delay and willingness
// vary per person. Some step aside in time, some are caught mid-stride.
export function avoidWave(a,frame,dt) {
  a.divert=Math.max(0,a.divert-dt);
  if (a.slipAge>=0) {
    a.slipAge+=dt;
    if (a.slipAge>=1.3) a.slipAge=-1;
  }
  if (a.side<0 || a.held || a.paired || a.slipAge>=0 || a.duel?.action ||
      a.duel?.fall || a.stamina<18) return;
  for (const h of frame.hazards) {
    if (h.type!=='water' || h.age<-.9+.12*a.phase || h.age>.99 ||
        Math.abs(h.x-a.x)>3.8) continue;
    if (h.fixed) {
      if (Math.abs(h.z-a.z)>1.8) continue;
      // Leave the short axis of the marked ellipse and step away from
      // the source. Keep the intended route inside the street.
      const t=frame.trucks.find(t=>!t.reserveUnit && t.model===h.source);
      if (!t) continue;
      a.helpingGoal.x=a.x+Math.sign(a.x-t.x)*2;
      a.helpingGoal.z=h.z+(Math.sign(a.z-h.z)||1)*2.4;
    } else {
      if (a.z<h.z-.75 || a.z>h.z+8) continue;
      a.helpingGoal.x=h.x+(Math.sign(a.x-h.x)||1)*(4.45+.07*a.phase);
      a.helpingGoal.z=Math.min(2.6,a.z+.64);
    }
    a.divert=.36;
    a.surge=0;
  }
}

export function stepField(s,dt,effects) {
  const u=s.session, f=u.field;
  if (!f || dt<=0) return;
  stepPress(s,dt,effects);
  f.awarded=Math.max(0,f.awarded-dt);
  const p=f.player;
  p.x=s.player.x; p.z=s.player.z;
  p.condition=s.tour?.care;
  recover(p,dt);
  const falling=s.slip.age>=0 || s.duel.player.fall>0;
  if (falling && !p.seenFall && !p.immune && !p.injury) {
    p.injury=10;
    p.incidentX=p.x;
    p.incidentZ=p.z;
    p.retreat=true;
  }
  p.seenFall=falling;
  // Turi retains steering. Leave the contact spot before accepting help.
  if (p.retreat && (!p.injury || (p.x-p.incidentX)**2+(p.z-p.incidentZ)**2>=1.8**2)) p.retreat=false;
  // Career goggles seal the eyes against new exposure. They neither
  // heal an existing injury nor cancel a direct canister impact. Sample
  // the same visible cloud as the lens, including the first return tick.
  const goggles=hasBonus(s.equipped,'goggles'), career=!!u.config?.career;
  if (!gloveFiltersMist(s) && u.camera.kind!=='spectator' && !(career && goggles)) {
    sampleEyes(p,s.duel.light,s,dt,goggles ? .25 : 1,career);
  } else { p.exposure=0; if (s.duel.light.phase!=='cloud') p.eyesExposed=false; }
  for (const a of u.crowd.agents) {
    tickCondition(a.condition,a,dt);
    if (a.side<0) continue;
    a.careRest=Math.max(0,a.careRest-dt);
    recover(a,dt);
    if (!a.helper) {
      sampleEyes(a,s.duel.light,s,dt,a.supplies?.mask ? mistFactor : 1);
      const fallen=a.duel?.fall>0;
      if (fallen && !a.seenFall && !a.immune) a.injury=7;
      a.seenFall=fallen;
    }
  }
  for (const op of f.press.crew) {
    recover(op,dt);
    tickCondition(op.condition,op,dt);
  }
  const wave=s.duel.chorus;
  // Finish one uninterrupted visit on the move after a group cue, then
  // resume coordinated stationary treatment once the street has settled.
  f.mobile=u.director.event==='disperse' || !!wave.id && s.elapsed<Math.max(wave.until,wave.hold)+visitTime;
  if (!f.mobile && u.crowd.tick%6===0) dispatch(s);
  for (const id of f.helpers) help(s,u.crowd.agents[id],dt);
}

export function aidLabel(s) {
  const f=s.session?.field;
  if (!f || s.tour?.walking || s.session.camera.kind==='spectator') return '';
  const p=f.player;
  const evacuation=rescueLabel(f);
  if (evacuation) return evacuation;
  if (!p.injury && !p.eyeSting && !(p.condition?.remaining && p.assigned>=0)) return f.awarded ? 'Ndihma u dha' : '';
  if (s.slip.age>=0) return 'Po rimerr ekuilibrin';
  if (p.retreat) return 'Largohu pak për ndihmë';
  if (p.help>0) return (p.eyeSting ? 'Serum fiziologjik · ' : 'Po merr ndihmë · ')+Math.min(99,Math.floor(p.help/visitTime*100))+'%';
  const h=s.session.crowd.agents[p.assigned];
  if (!h) return 'Rimëkëmbje · '+Math.ceil(Math.max(p.injury,p.eyeSting))+' s';
  const yaw=Math.atan2(h.x-p.x,p.z-h.z)-s.session.camera.yaw;
  return 'Shamikuqja '+Math.ceil(Math.sqrt(squareDistance(h,p)))+' m '+ '↑↗→↘↓↙←↖'[(Math.round(4*yaw/Math.PI)+8)%8];
}
