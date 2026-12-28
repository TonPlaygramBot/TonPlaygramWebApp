// A patient's rescue belongs to the current gathering. The projectile solver
// has already settled the damage. Only the volunteer can award first aid.
import { createAmbulance, dispatchAmbulance, stepAmbulance } from './ambulance.mjs';

export function rescueService() {
  return { patrolHits:{rubber:0,canister:0}, ambulance:createAmbulance(), patients:/** @type {number[]} */([]), transported:0 };
}

const patientAt=(u,id)=>id===-1 ? u.field.player : u.crowd.agents[id];

/** @param {'rubber'|'canister'|'burn'|'evacuation'} kind */
export function requestRescue(s,id,kind) {
  const u=s.session, f=u?.field;
  if (!f || s.paused || s.outcome || s.tour?.walking || u.inCustody) return false;
  const player=id===-1, p=patientAt(u,id);
  const officer=kind==='burn' || kind==='evacuation';
  if (officer && (!u.config?.career || player || p?.side!==-1 || p.withdrawn || p.boarding || p.evac)) return false;
  if (!p || (!player && ((!officer && p.side!==1) || p.helper || p.paired || p.held || p.hidden || p.visible===false)) ||
      (!officer && p.immune) || p.rescue || (player && s.player.custodyPose)) return false;
  const pose=player ? s.duel.player : p.duel;
  const body=player ? s.player : p;
  // Officer care goes directly to the same ambulance queue. A volunteer
  // is never pulled from a civilian to generate an assist on a police rig.
  const walking=player && u.config?.career && kind==='canister';
  p.rescue=officer ? 'waiting' : walking ? 'retreat' : 'down';
  if (officer) {
    pose.action=p.extinguishing=null;
    pose.flareAge=pose.flareCue=pose.withdraw=pose.rejoin=0;
    if (pose.flareSources) pose.flareSources.length=0;
    p.shield=p.surge=pose.reach=0;
    p.responding=p.closing=p.fallingBack=false;
  }
  p.rescueAge=0;
  p.incident=kind;
  p.injury=8;
  p.help=0;
  p.seenFall=true;
  p.retreat=false;
  body.vx=body.vz=0;
  pose.fall=walking ? 0 : 1.3;
  pose.dash=pose.guard=0;
  s.duel.engaged=true;
  if (player) {
    p.x=body.x;
    p.z=body.z;
    s.duel.held=s.duel.defending=s.sprinting=s.chanting=false;
    u.dash=u.pushTime=0;
    u.guard=u.calling=u.action=u.push=false;
    u.guide=null;
    // Release input now. The ordinary combat step interrupts the wind-up
    // and any object already released keeps its own trajectory.
    s.duel.commands.length=0;
  }
  f.patients.push(id);
  return true;
}

function clearPatient(p) {
  if (p.rescue==='aboard') p.hidden=false;
  p.rescue=p.incident='';
  p.rescueAge=p.injury=p.help=0;
  p.seenFall=false;
}

export function resetRescues(f,crowd) {
  // Only Career officer pickups survive leaving a district. Their IDs,
  // stretcher and route still belong to this exact district on return.
  let retained=0;
  for (const id of f.patients) {
    if (id<0) continue;
    if (crowd.agents[id].side<0) {
      f.patients[retained++]=id;
      continue;
    }
    const a=crowd.agents[id];
    clearPatient(a);
    a.duel.fall=0;
  }
  f.patients.length=retained;
  if (!f.patients.includes(f.ambulance.patient)) f.ambulance=createAmbulance();
}

// Return through the gathering's own open entrance, keeping the same run,
// equipment, district and camera. Never sweep a projectile along the return.
function discharge(s,id,p,transported) {
  const u=s.session, player=id===-1;
  const pose=player ? s.duel.player : p.duel;
  const body=player ? s.player : p;
  const treated=p.rescue==='treatment';
  if (player && u.config?.career) {
    u.field.patrolHits.rubber=u.field.patrolHits.canister=0;
    body.vx=body.vz=s.blur=0;
    if (treated) {
      pose.health=Math.min(100,pose.health+30);
      u.field.assisted++;
      s.events.push('pickup');
    }
  }
  clearPatient(p);
  p.immune=4;
  p.eyeSting=p.exposure=0;
  pose.fall=transported || treated ? 0 : .58;
  pose.immunity=Math.max(pose.immunity,2);
  pose.health=Math.max(pose.health,55);
  pose.balance=Math.max(pose.balance,62);
  if (!player) p.balance=pose.balance;
  const condition=player ? s.tour.care : p.condition;
  condition.kind=condition.source='';
  condition.load=condition.remaining=condition.treatment=0;
  condition.grace=4;
  if (transported) {
    u.field.transported++;
    body.x=player ? 0 : (id%2 ? 2 : -2);
    body.z=.5;
    pose.prevX=p.x=body.x;
    pose.prevZ=p.z=body.z;
    body.vx=body.vz=0;
  }
  if (player) {
    s.stagger=0;
    s.stamina=Math.max(55,s.stamina);
    s.notice=transported ? 'Pas ndihmës · Në hyrje të zonës' : 'Rimëkëmbje në vend';
    s.noticeTime=2;
  }
}

export function stepRescues(s,dt) {
  const u=s.session,f=u?.field;
  if (!f?.patients.length || s.paused || s.outcome || !(dt>0) || s.tour?.walking) return;
  const van=f.ambulance;
  let next;
  for (const id of f.patients) {
    const p=patientAt(u,id), pose=id===-1 ? s.duel.player : p.duel;
    p.rescueAge+=dt;
    if (id===-1 && (p.rescue==='retreat' || p.rescue==='treatment')) {
      pose.immunity=Math.max(1,pose.immunity);
      s.contact.respite=Math.max(.15,s.contact.respite);
      if (van.phase==='idle') dispatchAmbulance(van,-1,p,true);
      continue;
    }
    // Hold the settled portion of the original 1.3s fall, after impact.
    pose.fall=Math.max(.8,pose.fall);
    pose.immunity=Math.max(1,pose.immunity);
    p.injury=Math.max(1,p.injury);
    // If all volunteers are blocked or occupied, dispatch a crew anyway.
    // Allow an uninterrupted last second of hands-on care to finish.
    if (p.rescue==='down' && p.rescueAge>=5 && (!p.help || p.rescueAge>=6.3)) p.rescue='waiting';
    if (p.rescue==='waiting' && p.rescueAge>=0 && (next===undefined || id===-1)) next=id;
  }
  if (van.phase==='idle' && next!==undefined) {
    const p=patientAt(u,next);
    if (dispatchAmbulance(van,next,p)) p.rescue='loading';
  }
  const event=stepAmbulance(s,van,dt);
  if (!event) return;
  const id=van.patient, p=patientAt(u,id);
  if (event==='boarded') {
    p.rescue='aboard';
    if (id>=0) p.hidden=true;
  } else if (event==='complete') {
    f.patients.splice(f.patients.indexOf(id),1);
    if (p.side!==-1) {
      discharge(s,id,p,van.loaded);
    } else if (van.loaded) {
      clearPatient(p);
      p.withdrawn=p.hidden=p.inTransit=true;
      p.duel.fall=0;
      f.transported++;
      u.crowd.evacuated++;
    } else {
      // A blocked route isn't a pickup. Give other patients a turn and
      // wait before doing another set of clearance sweeps for this one.
      p.rescue='waiting';
      p.rescueAge=-2;
      f.patients.push(id);
    }
  }
}

export function rescueLabel(f) {
  const p=f.player;
  if (p.rescue==='retreat') return 'Drejt ambulancës';
  if (p.rescue==='treatment') return 'Po merr ndihmë';
  if (p.rescue==='aboard') return 'Në ambulancë';
  if (p.rescue==='loading') return f.ambulance.phase==='collect' ? 'Po të marrin me barelë' : 'Ambulanca po vjen';
  if (p.rescue==='waiting') return 'Në pritje të ambulancës';
  if (p.rescue==='down' && !p.help) {
    const cause=p.incident==='rubber' ? 'Plumb gome' : 'Goditje me kanace';
    return cause+(p.assigned>=0 ? ' · Po vjen ndihma' : ' · Kërkohet ndihmë');
  }
  return '';
}
