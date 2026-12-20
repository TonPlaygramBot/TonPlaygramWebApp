// A patient's rescue belongs to the current gathering. The projectile solver
// has already settled the damage. Only the volunteer can award first aid.
import { createAmbulance, dispatchAmbulance, stepAmbulance } from './ambulance.mjs';

export function rescueService() {
  return { ambulance:createAmbulance(), patients:/** @type {number[]} */([]), transported:0 };
}

const patientAt=(u,id)=>id===-1 ? u.field.player : u.crowd.agents[id];

/** @param {'rubber'|'canister'} kind */
export function requestRescue(s,id,kind) {
  const u=s.session, f=u?.field;
  if (!f || s.paused || s.outcome || s.tour?.walking || u.inCustody) return false;
  const player=id===-1, p=patientAt(u,id);
  if (!p || (!player && (p.side!==1 || p.helper || p.paired || p.held || p.hidden || p.visible===false)) ||
      p.immune || p.rescue || (player && s.player.custodyPose)) return false;
  const pose=player ? s.duel.player : p.duel;
  const body=player ? s.player : p;
  p.rescue='down';
  p.rescueAge=0;
  p.incident=kind;
  p.injury=8;
  p.help=0;
  p.seenFall=true;
  p.retreat=false;
  body.vx=body.vz=0;
  pose.fall=1.3;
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
  for (const id of f.patients) {
    if (id<0) continue;
    const a=crowd.agents[id];
    clearPatient(a);
    a.duel.fall=0;
  }
  f.patients.length=0;
  f.ambulance=createAmbulance();
}

// Return through the gathering's own open entrance, keeping the same run,
// equipment, district and camera. Never sweep a projectile along the return.
function discharge(s,id,p,transported) {
  const u=s.session, player=id===-1;
  const pose=player ? s.duel.player : p.duel;
  const body=player ? s.player : p;
  clearPatient(p);
  p.immune=4;
  p.eyeSting=p.exposure=0;
  pose.fall=transported ? 0 : .58;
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
    // Hold the settled portion of the original 1.3s fall, after impact.
    pose.fall=Math.max(.8,pose.fall);
    pose.immunity=Math.max(1,pose.immunity);
    p.injury=Math.max(1,p.injury);
    // If all volunteers are blocked or occupied, dispatch a crew anyway.
    // Allow an uninterrupted last second of hands-on care to finish.
    if (p.rescue==='down' && p.rescueAge>=5 && (!p.help || p.rescueAge>=6.3)) p.rescue='waiting';
    if (p.rescue==='waiting' && (next===undefined || id===-1)) next=id;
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
    discharge(s,id,p,van.loaded);
    f.patients.splice(f.patients.indexOf(id),1);
  }
}

export function rescueLabel(f) {
  const p=f.player;
  if (p.rescue==='aboard') return 'Në ambulancë';
  if (p.rescue==='loading') return f.ambulance.phase==='collect' ? 'Po të marrin me barelë' : 'Ambulanca po vjen';
  if (p.rescue==='waiting') return 'Në pritje të ambulancës';
  if (p.rescue==='down' && !p.help) {
    const cause=p.incident==='rubber' ? 'Plumb gome' : 'Goditje me kanace';
    return cause+(p.assigned>=0 ? ' · Po vjen ndihma' : ' · Kërkohet ndihmë');
  }
  return '';
}
