import { parkingFor } from './streetLayout.mjs';

// Arcade timing only. Each scheduled wave costs one full gauge.
export const flowSeconds = 3;
const travelSeconds = 4;
const refillSeconds = 9;
const ease = t => t * t * (3 - 2 * t);

/** @typedef {'parked' | 'flow' | 'leaving' | 'refill' | 'returning'} TruckState */
export function createTrucks(stage) {
  return parkingFor(stage).map(bay => ({
    ...bay, homeZ: bay.z, water: 1, flowAge: 0, travelAge: 0,
    state: /** @type {TruckState} */ ('parked')
  }));
}

// Alternate available vehicles, beginning with the first one along the route.
// The location of the player and the crowd never changes the schedule.
export function nextTruck(trucks, previous) {
  const ready = trucks.filter(t => t.state === 'parked' && t.water > 0);
  if (previous) return ready.find(t => t.model !== previous) ?? ready[0];
  return ready.sort((a, b) => b.homeZ - a.homeZ)[0];
}

function leave(truck) {
  truck.state = 'leaving';
  truck.travelAge = 0;
  truck.water = 0;
}

// One clock drives the ground cue, the visible water and the gauge. A lost
// source cancels even a pending warning, with no invisible area left behind.
export function supplyWave(truck, age, dt) {
  if (!truck || (truck.state !== 'parked' && truck.state !== 'flow')) return false;
  if (truck.water <= 0) { leave(truck); return false; }
  if (age < 0) return truck.state === 'parked';
  truck.state = 'flow';
  truck.flowAge = age;
  truck.water = Math.max(0, truck.water - Math.min(age, dt) / flowSeconds);
  if (age >= flowSeconds || truck.water < 1e-8) {
    leave(truck);
    return false;
  }
  return true;
}

export function moveTrucks(trucks, dt) {
  for (const truck of trucks) {
    if (truck.state === 'flow') continue;
    if (truck.state === 'parked') {
      if (!truck.water) leave(truck);
      continue;
    }
    truck.travelAge += dt;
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
    truck.z = truck.homeZ - Math.min(23, 68 + truck.homeZ) * ease(departing ? progress : 1 - progress);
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
export function waterContact(p, patch, size) {
  if (patch.age < 0 || patch.age >= flowSeconds) return 'dry';
  const dx = (p.x - patch.x) / size.width;
  const dz = (p.z - patch.z) / size.depth;
  const d2 = dx * dx + dz * dz;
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
