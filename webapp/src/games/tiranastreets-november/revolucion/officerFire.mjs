import { requestRescue } from './fieldRescue.mjs';
import { burnDelay } from './officerCondition.mjs';
import { clearHose, clearOutlet } from './arcadePhysics.mjs';
import { advanceFire } from './vehicleFire.mjs';
import { readyTruck, suspendTruck, flowSeconds } from './waterCycle.mjs';
import { unavailableOfficer } from './evacuation.mjs';

// One extinguisher in the active gathering. Store only a roster ID, so
// pausing or leaving the district cannot strand a reference to a borrowed rig.
/** @typedef {{target:number, vehicle?:ReturnType<typeof import('./vehicleFire.mjs').ignition>, panel?:{x:number,z:number}, age:number, aim:number, spray:number, x:number, z:number, yaw:number}} FireResponse */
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

// Keep one extinguisher in service. A person in distress takes priority.
// Vehicle jobs use a point on the inward panel, not the centre of a solid
// cab. The responder's normal gait, collisions and turning still apply.
function crewResponse(s,roster,unit,dt) {
  const fire=unit.fire;
  let helper=roster.find(a=>a.extinguishing?.vehicle===fire);
  if (helper && (!ready(s,helper) || square(helper,fire)>14**2 || !clearHose(s,helper,fire))) {
    helper.extinguishing=null;
    helper=undefined;
  }
  if (!helper) {
    let best=11**2;
    for (const a of roster) {
      if (a.side>0) break;
      const d=square(a,fire);
      if (d<best && a.unit==='fnsh' && ready(s,a) && clearHose(s,a,fire)) {
        best=d;
        helper=a;
      }
    }
    if (!helper) return;
    helper.extinguishing={target:-1,vehicle:fire,panel:{x:0,z:0},age:0,aim:0,spray:0,x:helper.x,z:helper.z,yaw:helper.yaw};
  }
  const r=helper.extinguishing;
  helper.shield=helper.surge=helper.duel.guard=0;
  helper.closing=false;
  const dx=helper.x-fire.x,dz=helper.z-fire.z;
  const c=Math.cos(fire.yaw),sn=Math.sin(fire.yaw);
  const width=unit.halfWidth ?? (unit.riders ? .68 : 1.14);
  const depth=unit.halfDepth ?? (unit.riders ? 1.04 : 3.19);
  const u=Math.max(-width,Math.min(width,dx*c-dz*sn));
  const v=Math.max(-depth,Math.min(depth,dx*sn+dz*c));
  const x=fire.x+u*c+v*sn,z=fire.z+v*c-u*sn;
  r.panel.x=x; r.panel.z=z;
  const gap=Math.max(.01,Math.hypot(helper.x-x,helper.z-z));
  r.yaw=Math.atan2(helper.x-x,helper.z-z);
  r.x=x+2.25*Math.sin(r.yaw);
  r.z=z+2.25*Math.cos(r.yaw);
  r.age+=dt;
  const aligned=gap>1 && gap<3.4 && Math.cos(helper.yaw-r.yaw)>.88;
  r.aim=aligned ? r.aim+dt : 0;
  r.spray=r.aim>.38 ? r.spray+dt : 0;
  if (r.spray>.2) fire.suppression+=dt/2.3;
  return helper;
}

// A prolonged flame can use one parked outlet after the colleague's
// initial response window. It never creates an offensive water patch.
function officerResponse(s,roster,dt) {
  const trucks=s.trucks ?? [];
  for (const t of trucks) {
    const id=t.rescueJet?.patient;
    if (id==null) continue;
    const p=roster[id];
    if (!burning(p) || !t.water || !t.energy || t.fire || t.charred || t.offStreet ||
        t.state!=='parked' || t.visible===false || square(t,p)>22**2 || !clearOutlet(s,p,t)) t.rescueJet=null;
  }
  for (const p of roster) {
    if (p.side>0) break;
    if (!(p.duel?.flareAge>=burnDelay) || !clear(p)) continue;
    if (p.duel.flareCue>0) {
      let source=trucks.find(t=>t.rescueJet?.patient===p.id);
      if (!source) {
        let best=22**2;
        for (const t of trucks) {
          const d=square(t,p);
          if (d<best && !t.charred && readyTruck(t) &&
              !s.hazards?.some(h=>h.type==='water' && h.source===t.model) && clearOutlet(s,p,t)) {
            best=d;
            source=t;
          }
        }
        if (!source) continue;
        source.rescueJet={type:'rescue',patient:p.id,x:p.x,z:p.z,y:1.25,age:0};
      }
      const jet=source.rescueJet;
      jet.x=p.x;
      jet.z=p.z;
      const used=Math.min(dt,source.water*flowSeconds);
      source.water=Math.max(0,source.water-used/flowSeconds);
      jet.age+=used;
      if (jet.age>=1.2-1e-9) p.duel.flareCue=0;
      if (source.water<1e-8 || !p.duel.flareCue) source.rescueJet=null;
    }
    if (!p.duel.flareCue) requestRescue(s,p.id,'burn');
  }
}

function vehicleResponse(s,roster,dt,personal,assigned) {
  const vans=s?.duel?.van, trucks=s?.trucks;
  const cars=s?.session?.field?.streetCars;
  const quads=s?.session?.field?.supportKarts;
  if (!trucks || !(cars?.some(c=>c.fire) || quads?.some(k=>k.fire) || vans?.fire || vans?.custody?.fire ||
      trucks.some(t=>t.fire || t.rescueJet?.target))) {
    // An unstreamed Career car can finish burning on the host clock.
    if (assigned) assigned.extinguishing=null;
    return;
  }
  // Jobs stay in the district, including Career's slower bystander ticks.
  const units=[...trucks,vans,vans?.custody,...(cars ?? []),...(quads ?? [])].filter(u=>u?.fire);
  // Finish the current job before taking another. Array order can change
  // if a second fire starts on a truck earlier in the fleet.
  let assignment=assigned?.extinguishing?.vehicle;
  for (const unit of units) {
    const fire=unit.fire;
    if (fire.age<.55) continue;
    let source=trucks.find(t=>t.rescueJet?.target===fire);
    if (source && (!source.water || source.state!=='parked' || source.fire || source.offStreet ||
        source.visible===false || !source.energy || !clearHose(s,source,fire,3.6))) {
      source.rescueJet=null;
      source=undefined;
    }
    const helper=!source && !personal && (!assignment || assignment===fire)
      ? crewResponse(s,roster,unit,dt) : undefined;
    if (helper) assignment=fire;
    // Give an approaching officer a chance, then cover them if blocked.
    if (!source && fire.age>(helper ? 4.5 : 1.1) && !helper?.extinguishing?.spray) {
      let best=22**2;
      for (const t of trucks) {
        const d=square(t,fire);
        if (d<best && readyTruck(t) && !s.hazards?.some(h=>h.type==='water' && h.source===t.model) &&
            clearHose(s,t,fire,3.6)) {
          source=t;
          best=d;
        }
      }
      if (source) {
        if (helper) helper.extinguishing=null;
        source.rescueJet={type:'rescue',target:fire,x:fire.x,z:fire.z,y:unit.height ?? (unit.model ? 2.85 : 2.42),age:0};
      }
    }
    if (source) {
      const jet=source.rescueJet;
      const used=Math.min(dt,source.water*flowSeconds);
      source.water=Math.max(0,source.water-used/flowSeconds);
      jet.age+=used;
      fire.suppression+=Math.min(used,Math.max(0,jet.age-.48))/1.55;
      if (source.water<1e-8) { source.water=0; source.rescueJet=null; }
    }
  }
  for (const unit of units) {
    advanceFire(unit,dt);
    if (unit.charred && unit.model) {
      unit.energy=0;
      suspendTruck(unit,s.hazards ?? []);
    }
  }
  for (const t of trucks) if (t.rescueJet && t.rescueJet.patient==null && !units.some(u=>u.fire===t.rescueJet.target)) t.rescueJet=null;
  for (const a of roster) if (a.extinguishing?.vehicle &&
      !units.some(u=>u.fire===a.extinguishing.vehicle)) a.extinguishing=null;
}

export function stepOfficerFire(crowd,frame,dt,visible) {
  if (!(dt>0) || frame.blockers?.paused) return;
  const s=frame.blockers, roster=crowd.agents;
  const district=s ?? frame.recovery;
  const career=district?.session?.config?.career;
  if (career && !district.outcome && !district.tour?.walking) officerResponse(district,roster,dt);
  // Don't interrupt an extinguisher if no working truck could take over.
  const needsHelper=p=>burning(p) && !(career && p.duel.flareAge>=burnDelay &&
    district.trucks?.some(t=>t.rescueJet?.patient===p.id));
  let helper, patient, first, assigned;
  for (const a of roster) {
    if (a.side>0) break;
    if (!first && needsHelper(a)) first=a;
    if (!a.extinguishing) continue;
    if (a.extinguishing.vehicle) {
      assigned=a;
      continue;
    }
    const p=roster[a.extinguishing.target];
    if (!helper && s && needsHelper(p) && ready(s,a) && square(a,p)<12**2 && visible(s,a,p)) {
      helper=a;
      patient=p;
    } else a.extinguishing=null;
  }
  if (first && assigned) assigned.extinguishing=null;
  vehicleResponse(s ?? frame.recovery,roster,dt,!!first,assigned);
  if (!s || !first || s.outcome || s.tour?.walking) {
    if (helper) helper.extinguishing=null;
    return;
  }
  if (!helper) {
    let nearest=10**2;
    for (const p of roster) {
      if (p.side>0) break;
      if (!needsHelper(p) || p.duel.flareCue<.7) continue;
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
