import { parkingFor } from './streetLayout.mjs';
import { toptaniIndex, toptaniPosts } from './toptani.mjs';

// Arcade timing only. Each scheduled wave costs one full gauge.
export const flowSeconds = 3;
const travelSeconds = 4;
const refillSeconds = 9;

// Free Protest. One whole-vehicle arcade meter, independent of the water
// supply, campaign retirements and the artwork on each individual mesh.
export const truckCapacity = 5;
// Count Turi's direct contacts separately from ordinary marks and group
// rounds. Each truck keeps at most one service cycle's worth of shot IDs.
export const flareLimit = 6;
export const truckFlashSeconds = .38;
export const serviceRestSeconds = 4;
export const serviceSeconds = serviceRestSeconds + 2 * travelSeconds + 12;

export function truckStatus(t) {
  if (t.charred) return 'I shkrumbuar';
  if (t.career && !t.energy) return 'Jashtë funksionit';
  if (t.fire) return 'Në flakë';
  if (t.painted) return 'Me bojë';
  if (t.recovery > 0) return 'Rikthim ' + Math.ceil(t.recovery) + 's';
  if (t.flareContacts?.length && t.energy) {
    const wear=t.energy<truckCapacity ? ' · '+t.energy+'/'+truckCapacity : '';
    return 'Flaka ' + t.flareContacts.length + '/' + flareLimit + wear;
  }
  return t.energy ? t.energy + '/' + truckCapacity : 'Jashtë loje';
}

export const drainSeconds = 5.4;
export const pushSegments = 6;
const ease = t => t * t * (3 - 2 * t);

/** @typedef {'parked' | 'flow' | 'leaving' | 'refill' | 'returning' | 'supplying' | 'draining' | 'offline'} TruckState */

// Parked scenery beyond the existing runs, [left depth, right depth].
// The boulevard bays run parallel to the kerb. Leave the Dajti cycle
// strip, the theatre's trees and the narrow Durrësit street clear.
const reserveBays = new Map([
  [0, [55, 46]], [1, [57, 48]], [2, [null, 51]],
  [4, [43, 39]], [5, [56, 47]]
]);

// Local game-space bays, ordered like cityWalk.districts. Each side has
// [offset from centre, depth, inward yaw, optional end of usable lane].
// Stage both cabs ahead of the standing rank, with a slight
// right-hand lead for the opening warning. FNSH flank the tanks.
// Story checkpoints, practice and the vehicle gallery keep their own marks.
const gatheringBays = [
  [[8.00, 11.25, .05], [8.20, 11.15, .096]], // Skënderbej
  [[7.95, 11.25, 0],    [7.85, 11.15, 0]],    // Piramida
  [[7.782, 11.25, 0],   [7.95, 11.15, 0]],    // Dajti, narrow cycle-strip margin
  // The theatre trees split the verges. Stop before the next trunk,
  // even when the lane itself would be clear of buildings.
  [[11.15, 13.6, 0, 41.5], [8.25, 13.35, .09, 23.35]], // Teatri
  [[9.50, 14.50, 0, 34], [8.15, 12.6, .052, 21]], // Toptani, clear the medical van
  [[8.35, 11.25, 0],     [8.10, 11.15, .04]],  // Bashkia
  [[8, 11.25, 0, 29.5],  [8.25, 11.15, .072, 37.6]] // Durrësit, before the two service vans
];

/** @param {number} stage @param {number} [district] */
export function createTrucks(stage, district = -1, free = true, career = false) {
  const extra = stage === 0 ? reserveBays.get(district) : undefined;
  const bays = parkingFor(stage);
  const pair = stage === 0 ? gatheringBays[district] : undefined;
  const slots = bays.map((bay,i) => {
    if (!pair) return {...bay, reserveUnit:false, travelLimit:23};
    const [offset,depth,inset,end]=pair[i], side=Math.sign(bay.x);
    // The refill clock can run before the formation's first simulation
    // step, including when the player starts in a neighbouring district.
    const reserve=extra?.[i];
    const limit=Math.min(end ?? Infinity, reserve==null ? Infinity : reserve-8.5);
    return {model:bay.model, x:side*offset, z:-depth, yaw:Math.PI-side*inset,
      reserveUnit:false, laneEnd:end, travelLimit:Math.min(23,limit-depth)};
  });
  if (extra) extra.forEach((depth, i) => {
    if (depth == null) return;
    const side = i ? 1 : -1;
    const parallel = district === 1 || district === 2;
    slots.push({
      model: bays[1 - i].model, reserveUnit: true, travelLimit: 0,
      x: side * (parallel ? 7.84 : 8.35), z: -depth, yaw: parallel ? Math.PI : Math.PI - side * .1
    });
  });
  // Split the junction across two streets. The original fourth slot is
  // retained in sandbox only. Each active water source still owns its model.
  const fixedPost = free && stage===0 && district===toptaniIndex;
  if (fixedPost) {
    slots.length=toptaniPosts.length;
    slots.forEach((slot,i)=>Object.assign(slot,toptaniPosts[i],{travelLimit:0}));
  }
  // Career stages both cabs immediately behind the Bush rail. Keep
  // its central opening, the trees to the west and the third post clear.
  if (fixedPost && career) for (let i=0;i<2;i++) {
    Object.assign(slots[i],{x:i ? 6.8 : -6.8, z:-48.68, yaw:Math.PI});
  }
  return slots.map(bay => ({
    ...bay, fixedPost, career, id: bay.model + (bay.reserveUnit ? '-2' : '-1'),
    fire: /** @type {ReturnType<typeof import('./vehicleFire.mjs').ignition>|null} */ (null),
    charred:false,
    rescueJet: /** @type {{type:string,target?:ReturnType<typeof import('./vehicleFire.mjs').ignition>,patient?:number,x:number,z:number,y:number,age:number}|null} */ (null),
    homeZ: bay.z, colour: 0, painted: false, energy: truckCapacity,
    formation: /** @type {{front:number,rear:number,goal:number,speed:number,holding:boolean}|null} */ (null),
    guardRun: /** @type {{span:number,start:number,progress:number,back:boolean}|null} */ (null),
    recovery: 0, exitZ: bay.z, scored: false, lastRound: -1, lastVolley: -1, flash: 0,
    flareContacts: /** @type {number[]} */ ([]),
    glassHits: /** @type {import('./parkedVan.mjs').GlassContact[]} */ ([]),
    glassTime: 0,
    water: 1, flowAge: 0, travelAge: 0, jetsStarted: 0,
    drainAge: 0, reserve: 0, offStreet: false,
    state: /** @type {TruckState} */ ('parked')
  }));
}

function clearWaves(truck, hazards) {
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    if (h.type === 'water' && h.source === truck.model) hazards.splice(i, 1);
  }
}

// A story transition, independent of the player's location and street art.
// First clear the active wave, otherwise pick the next truck with water.
// Even an empty truck can retire, but it cannot create a fresh puddle.
export function retireTruck(trucks, hazards) {
  trucks = trucks.filter(t => !t.reserveUnit);
  const source = hazards.find(h => h.type === 'water')?.source;
  const truck = trucks.find(t => t.model === source && (t.state === 'flow' || t.state === 'parked'))
    ?? trucks.find(t => t.state === 'flow') ?? nextTruck(trucks)
    ?? trucks.find(t => t.state === 'returning') ?? trucks.find(t => t.state === 'leaving')
    ?? trucks.find(t => t.state === 'refill');
  if (!truck) return;
  clearWaves(truck, hazards);
  truck.offStreet = truck.state === 'refill';
  truck.reserve = truck.offStreet ? 0 : truck.water;
  truck.water = truck.reserve;
  truck.flowAge = truck.drainAge = 0;
  truck.state = truck.reserve > 0 ? 'draining' : 'offline';
  return truck;
}

function drain(truck, age) {
  const t = Math.min(1, age / drainSeconds);
  truck.drainAge = t * drainSeconds;
  truck.water = truck.reserve * (1 - t) ** 2;
  if (t >= 1) truck.state = 'offline';
}

// Keep the opening order tied to the original bays. If a truck is still
// catching up with its rank it cannot start another warning.
export function readyTruck(t) {
  return !t.fire && !t.rescueJet && !t.reserveUnit && !t.offStreet && t.visible!==false && !t.painted && !t.recovery &&
    (!t.formation || t.z<=t.formation.goal+2.4) &&
    !t.guardRun && t.state === 'parked' && t.water > 0 && t.energy>0;
}
export function nextTruck(trucks, previous) {
  const ready = trucks.filter(readyTruck);
  if (previous) return ready.find(t => t.model !== previous) ?? ready[0];
  return ready.sort((a, b) => (b.formation?.front ?? b.homeZ) - (a.formation?.front ?? a.homeZ))[0];
}

function leave(truck) {
  truck.state = truck.fixedPost ? 'supplying' : 'leaving';
  truck.travelAge = 0;
  truck.water = 0;
}

// The lead white truck and its black partner normally take turns. Stepping
// two slots per tank cycles through all three looks even with one cab away.
// An undyed wave retains the original blue/white highlights of its source.
const waterDyes = [0, 0xba895b, 0x018c84];
export function waterDye(truck, pending = false) {
  const cycle = Math.max(0, (truck.jetsStarted ?? 0) - (pending ? 0 : 1));
  return waterDyes[(2 * cycle + Number(truck.model === 'black')) % waterDyes.length];
}

// One clock drives the ground cue, the visible water and the gauge. A lost
// source cancels even a pending warning, with no invisible area left behind.
export function supplyWave(truck, age, dt) {
  if (!truck || truck.energy===0 || truck.fire || truck.rescueJet || truck.reserveUnit || truck.guardRun || truck.offStreet || truck.visible===false ||
      (truck.state !== 'parked' && truck.state !== 'flow')) return false;
  if (truck.water <= 0) { leave(truck); return false; }
  if (age < 0) return truck.state === 'parked';
  if (truck.state === 'parked') truck.jetsStarted = (truck.jetsStarted ?? 0) + 1;
  truck.state = 'flow';
  truck.flowAge = age;
  truck.water = Math.max(0, truck.water - Math.min(age, dt) / flowSeconds);
  if (age >= flowSeconds || truck.water < 1e-8) {
    leave(truck);
    return false;
  }
  return true;
}

// Keep the suspension cycle and scene motion on exactly the same path.
export function refillSpan(truck) {
  const end=truck.formation?.rear ?? -68;
  return Math.max(0,Math.min(truck.travelLimit ?? 23,truck.homeZ-end));
}

// Stop at the actual contact pose, even during a refill trip. Never
// jump back to an earlier home bay after the crew puts the fire out.
export function stopTruck(truck,hazards) {
  truck.guardRun=null;
  truck.rescueJet=null;
  truck.homeZ=truck.z;
  truck.flowAge=truck.travelAge=0;
  if (truck.formation) truck.formation.speed=0;
  if (!truck.reserveUnit) clearWaves(truck,hazards);
  truck.state='parked';
}

// Only the active source can cancel its own scheduled wave. The parked
// extras may share a model with it but never supply water.
export function suspendTruck(truck, hazards) {
  truck.guardRun=null;
  truck.rescueJet=null;
  // A short, purely visual splash only uses water still on board.
  const disabled = truck.painted || (truck.career && !truck.energy);
  truck.reserve = disabled || truck.reserveUnit ? 0 : truck.water;
  truck.state = 'offline';
  truck.flowAge = truck.travelAge = truck.water = 0;
  truck.exitZ = truck.z;
  truck.recovery = disabled ? 0 : serviceSeconds;
  if (truck.reserveUnit) return;
  clearWaves(truck, hazards);
}

// Evaluate all phases from one remaining time. A district switch freezes
// that clock. Resume at the same pose, even midway down a refill lane.
export function serviceTruck(t, remaining) {
  if (t.career && !t.energy) return;
  t.recovery = remaining < 1e-8 ? 0 : remaining;
  if (!t.recovery) {
    t.state = 'parked';
    t.water = 1;
    t.energy = truckCapacity;
    if (t.flareContacts) t.flareContacts.length=0;
    if (t.glassHits) t.glassHits.length=0;
    t.reserve = 0;
    t.z = t.homeZ;
    t.travelAge = 0;
    return;
  }
  const elapsed = serviceSeconds - remaining;
  t.water = 0;
  if (t.reserveUnit || t.fixedPost || elapsed < serviceRestSeconds - 1e-8) {
    t.state = 'offline';
    t.z = t.exitZ;
    t.travelAge = 0;
    return;
  }
  t.reserve = 0;
  const bay = t.homeZ - refillSpan(t);
  if (elapsed < serviceRestSeconds + travelSeconds - 1e-8) {
    t.state = 'leaving';
    t.travelAge = Math.max(0, elapsed - serviceRestSeconds);
    t.z = t.exitZ + (bay - t.exitZ) * ease(t.travelAge / travelSeconds);
  } else if (remaining > travelSeconds + 1e-8) {
    t.state = 'refill';
    t.travelAge = Math.max(0, elapsed - serviceRestSeconds - travelSeconds);
    t.z = bay;
  } else {
    t.state = 'returning';
    t.travelAge = Math.max(0, travelSeconds - remaining);
    t.z = bay + (t.homeZ - bay) * ease(t.travelAge / travelSeconds);
  }
}

export function moveTrucks(trucks, dt) {
  for (const truck of trucks) {
    if (truck.glassHits?.length) truck.glassTime+=dt;
    if (truck.flash > 0) truck.flash = Math.max(0, truck.flash - dt);
    if (truck.fire || truck.rescueJet || truck.charred) continue;
    if (truck.recovery > 0) {
      serviceTruck(truck, truck.recovery - dt);
      continue;
    }
    if (truck.reserveUnit || truck.state === 'flow' || truck.state === 'offline') continue;
    if (truck.state === 'draining') {
      drain(truck, truck.drainAge + dt);
      continue;
    }
    if (truck.state === 'parked') {
      if (!truck.water) leave(truck);
      continue;
    }
    truck.travelAge += dt;
    // A fixed post has no safe reversing lane around the corner. Retain
    // the body, collision and normal service duration throughout resupply.
    if (truck.state==='supplying') {
      truck.water = Math.min(1,truck.travelAge/(refillSeconds+2*travelSeconds));
      if (truck.water>=1-1e-8) {
        truck.state='parked';
        truck.water=1;
        truck.flowAge=truck.travelAge=0;
      }
      continue;
    }
    if (truck.state === 'refill') {
      truck.water = Math.min(1, truck.travelAge / refillSeconds);
      if (truck.water >= 1) {
        truck.state = 'returning';
        truck.travelAge = 0;
      }
      continue;
    }
    const departing = truck.state === 'leaving';
    const progress = Math.min(1, truck.travelAge / travelSeconds);
    // Stay in the side lane and stop before the assembly at the far end.
    truck.z = truck.homeZ - refillSpan(truck) * ease(departing ? progress : 1 - progress);
    if (progress >= 1) {
      truck.state = departing ? 'refill' : 'parked';
      truck.flowAge = truck.travelAge = 0;
    }
  }
}

// The moving patch has a slick inner disc and a wider cosmetic fringe.
// Once the foam settles only the fringe remains.
export const slickScale = .68;
export function hasFoam(age) { return age >= 0 && age < flowSeconds * .52; }
export function patchDistanceSquared(p, patch, size) {
  const dx = (p.x - patch.x) / size.width;
  const dz = (p.z - patch.z) / size.depth;
  return dx * dx + dz * dz;
}
export function waterContact(p, patch, size) {
  if (patch.age < 0 || patch.age >= flowSeconds) return 'dry';
  const d2 = patchDistanceSquared(p, patch, size);
  if (d2 > 1) return 'dry';
  return hasFoam(patch.age) && d2 <= slickScale * slickScale ? 'slip' : 'wet';
}

// The gallery owns its two clocks. It runs a shortened example of the same
// cycle, with both trucks still visible at the far end while refilling.
export function previewTrucks(stage) {
  const trucks = createTrucks(stage);
  if (trucks[0].model === 'black') trucks.reverse();
  for (const t of trucks) {
    t.homeZ = t.z = -17;
    // Enter on the opening spray so short visits also see both colours.
    supplyWave(t, .95, .95);
  }
  return trucks;
}

export function previewStep(trucks, dt) {
  for (const truck of trucks) {
    if (truck.state === 'parked' || truck.state === 'flow') {
      const delta = dt * (truck.model === 'white' ? .6 : .47);
      supplyWave(truck, truck.flowAge + delta, delta);
    } else {
      moveTrucks([truck], dt * (truck.state === 'refill' ? 4 : 1.7));
    }
  }
}

// Sample the same drain curve directly, so seeking and reduced motion
// cannot accidentally run the refill clock or modify a story truck.
export function previewBreakdown(trucks, elapsed, reduced) {
  for (const t of trucks) {
    const age = reduced ? 1.7 : elapsed % 10 - (t.model === 'white' ? 1 : 2.35);
    t.state = 'parked';
    t.water = 1;
    t.flowAge = t.drainAge = t.reserve = 0;
    if (age >= 0) {
      retireTruck([t], []);
      drain(t, age);
    }
  }
}
