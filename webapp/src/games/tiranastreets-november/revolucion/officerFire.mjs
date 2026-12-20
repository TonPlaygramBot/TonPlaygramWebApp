import { unavailableOfficer } from './evacuation.mjs';

// One extinguisher in the active gathering. Store only a roster ID, so
// pausing or leaving the district cannot strand a reference to a borrowed rig.
/** @typedef {{target:number, age:number, aim:number, spray:number, x:number, z:number, yaw:number}} FireResponse */
const clear=a=>a && a.side<0 && a.duel && !unavailableOfficer(a) && !a.hidden && a.visible!==false &&
  !a.held && !a.paired && !a.custodyPose && !a.duel.fall && a.state!=='stumble' && a.state!=='recover';
const burning=a=>clear(a) && a.duel.flareCue>0;
const square=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;

function ready(s,a) {
  const v=a.duel,c=s.contact;
  return clear(a) && !a.injury && !a.eyeSting && !a.relocating && !a.rush && !a.lightStep &&
    !a.responding && !a.fallingBack && !a.slipping && !a.receiving && !a.helper && a.supportFor<0 &&
    !v.withdraw && !v.rejoin && !v.action && !v.reaction && !v.stun && !v.reach && !v.painted &&
    !v.brain?.ward?.active && a.stamina>16 && a.balance>18 && v.health>0 &&
    a.id!==c?.ownerId && a.id!==c?.approachId && a.id!==c?.attendingId && a.id!==c?.replyId &&
    !c?.responders?.some(r=>r.id===a.id) &&
    !(s.duel.light?.phase==='signal' && a.id===s.duel.light.emitterId);
}

export function stepOfficerFire(crowd,frame,dt,visible) {
  if (!(dt>0) || frame.blockers?.paused) return;
  const s=frame.blockers, roster=crowd.agents;
  let helper, patient, first;
  for (const a of roster) {
    if (a.side>0) break;
    if (!first && burning(a)) first=a;
    if (!a.extinguishing) continue;
    const p=roster[a.extinguishing.target];
    if (!helper && s && burning(p) && ready(s,a) && square(a,p)<12**2 && visible(s,a,p)) {
      helper=a;
      patient=p;
    } else a.extinguishing=null;
  }
  if (!s || !first || s.outcome || s.tour?.walking) {
    if (helper) helper.extinguishing=null;
    return;
  }
  if (!helper) {
    let nearest=10**2;
    for (const p of roster) {
      if (p.side>0) break;
      if (!burning(p) || p.duel.flareCue<.7) continue;
      for (const a of roster) {
        if (a.side>0) break;
        const distance=square(a,p);
        if (a!==p && distance<nearest && ready(s,a) && visible(s,a,p)) {
          nearest=distance;
          helper=a;
          patient=p;
        }
      }
    }
    if (!helper) return;
    helper.extinguishing={target:patient.id,age:0,aim:0,spray:0,x:helper.x,z:helper.z,yaw:helper.yaw};
  }
  const r=helper.extinguishing;
  helper.shield=helper.surge=helper.duel.guard=0;
  helper.closing=false;
  const dx=helper.x-patient.x,dz=helper.z-patient.z;
  // Keep the nozzle clear of the moving uniform. Follow a little of
  // the colleague's stride so their retreat cannot swallow the spray.
  const distance=Math.hypot(dx,dz), scale=2.03/Math.max(.05,distance);
  r.x=patient.x+dx*scale+.27*(patient.vx || 0);
  r.z=patient.z+dz*scale+.27*(patient.vz || 0);
  r.yaw=Math.atan2(dx,dz);
  r.age+=dt;
  const inReach=distance>1.39 && distance<2.35 && Math.cos(helper.yaw-r.yaw)>.84;
  r.aim=inReach ? Math.min(.38,r.aim+dt) : 0;
  if (!inReach || r.aim<.38) {
    r.spray=0;
    return;
  }
  r.spray+=dt;
  // The mist shortens the visible burn, not the guaranteed recovery.
  // A run-up and a full spray beat remain readable even at arm's length.
  if (r.age>1.35) patient.duel.flareCue=Math.max(0,patient.duel.flareCue-3.35*dt);
  if (!patient.duel.flareCue) helper.extinguishing=null;
}
