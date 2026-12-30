import { assignPatrolKarts } from './supportKart.mjs';

// Piramida in Career only. Leave the Sprinter service and transfer lanes at
// |x|=11.65 clear, including the return trip from the government buildings.
// These are parked reserves, behind the two rank trucks and both backups.
const reserveZ=-28.5, travel=2.45;
export const PYRAMID_VAN_BAYS = [-41,-50,-59].flatMap((z,i)=>
  [-7.84,7.84].map(x=>({x,z,yaw:Math.PI,halfWidth:1.12,halfDepth:2.85,
    unit:i===2 ? 'shqiponja' : 'fnsh'})));

export function setupPyramidFleet(s) {
  if (!s.session.config?.pyramidStart || !s.session.config.career ||
      s.session.mode!=='free' || s.tour.district!==1 || s.session.field.reserveVans) return;
  assignPatrolKarts(s,-20.35,false);
  s.session.field.reserveVans=PYRAMID_VAN_BAYS;
  for (const t of s.trucks) {
    if (t.formation || t.fire || t.charred || !t.energy || t.state!=='parked') continue;
    if (t.reserveUnit) {
      t.homeZ=t.z=t.exitZ=reserveZ;
    } else {
      // The regular forward bay already clears the first-aid shuttle and
      // press van. Start 2.45 m further back, still ahead of the rank.
      const front=t.homeZ;
      t.homeZ=t.z=t.exitZ=front-travel;
      t.formation={front,rear:reserveZ+8.5,goal:t.homeZ,speed:0,holding:false};
    }
  }
}

// The ordinary support-line motor still owns braking, obstacle handling,
// refilling and withdrawal. Only the target changes while assembling.
export function stepPyramidFleet(s,dt) {
  const u=s.session, opening=u.pyramidOpening;
  if (!u.config?.pyramidStart || !opening || !(dt>0)) return;
  for (const t of s.trucks) {
    if (!t.formation || t.reserveUnit) continue;
    const staging=opening.phase==='line' || opening.phase==='disperse';
    const line=u.crowd.line;
    if (!staging || line.time || line.departed || line.recallPatrols || line.advance>0) {
      t.stagingGoal=undefined;
      continue;
    }
    const progress=opening.phase==='line' ? 0 : Math.min(1,opening.age/1.8);
    t.stagingGoal=t.formation.front-travel*(1-progress);
  }
}
