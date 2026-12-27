const finite = value => Number.isFinite(value) ? value : 0;

// Drivers and crossing civilians see the same rider and both wheels. Project
// the bicycle onto the vehicle's axes, keeping the rider's 40 cm radius and
// the existing 20 cm side / 40 cm front margin beyond that footprint.
const walker = {side:.6, front:.8};
export function crossingPadding(carHeading, riderHeading, bike) {
  if (!bike) return walker;
  const angle = finite(carHeading) - finite(riderHeading);
  const along = Math.abs(Math.cos(angle)), across = Math.abs(Math.sin(angle));
  return {
    side: .2 + Math.max(.4, (across * bike.length + along * bike.width) / 2),
    front: .4 + Math.max(.4, (along * bike.length + across * bike.width) / 2),
  };
}

// The driver waits another 10 cm either side of the lane. A person already
// inside that strip must also be able to finish passing a stopped bumper.
export const DRIVER_SIDE_MARGIN = .1;
export const civilianDriver = car => car.npcDriver === true && !car.driver && !car.service &&
  !car.forceVehicle && !car.responsePhase && car.model !== 'police';

/** Heading uses the same -Z nose convention as vehicles and walking actors. */
export function actorVelocity(actor) {
  const speed = finite(actor.speed), heading = finite(actor.heading);
  return {x: Number.isFinite(actor.vx) ? actor.vx : -Math.sin(heading) * speed,
    z: Number.isFinite(actor.vz) ? actor.vz : -Math.cos(heading) * speed};
}

/** Continuous relative sweep against the oriented vehicle footprint. Unlike
 * sampled positions, this catches a fast car between two prediction instants. */
export function sweptVehicleConflict(car, actor, velocity, halfWidth, halfLength, horizon = 1.8) {
  return vehicleEntryTime(car, actor, velocity, halfWidth, halfLength, horizon) < Infinity;
}

// Return seconds to the first contact or Infinity. The ordinary collision
// query above always uses the full footprint, including overlaps at t=0.
export function vehicleEntryTime(car, actor, velocity, halfWidth, halfLength, horizon, crossing = false) {
  const heading = finite(car.heading), fx = -Math.sin(heading), fz = -Math.cos(heading);
  const dx = actor.x - car.x, dz = actor.z - car.z, c = actorVelocity(car);
  const vx = velocity.x - c.x, vz = velocity.z - c.z;
  const front = dx * fx + dz * fz, side = dx * fz - dz * fx;
  const along = vx * fx + vz * fz, across = vx * fz - vz * fx;
  // Only waive the soft margin when the entire body clears a stopped
  // vehicle and the chosen direction preserves that separation.
  if (crossing && c.x*c.x+c.z*c.z < 1e-6 && Math.abs(front)<=halfLength && Math.abs(side)<=halfWidth+DRIVER_SIDE_MARGIN) {
    const clearFront = Math.abs(front)>=halfLength-.4 && front*along>=-1e-7;
    const clearSide = Math.abs(side)>=halfWidth-.2 && side*across>=-1e-7;
    if ((clearFront || clearSide) && vx*vx+vz*vz>.0001)
      return Infinity;
    // An oblique crossing can approach a stopped bumper slightly yet
    // clear the driver's entire lane before reaching it. Along the straight
    // step the smallest front clearance occurs at the far side of the lane.
    if (civilianDriver(car) && c.x === 0 && c.z === 0 && front > halfLength-.4 &&
        along < 0 && Math.abs(across) > .01) {
      const exitTime = (halfWidth + DRIVER_SIDE_MARGIN - Math.sign(across)*side) / Math.abs(across);
      if (exitTime <= horizon && front + along*exitTime > halfLength-.4) return Infinity;
    }
  }
  let enter = 0, leave = Math.max(0, horizon);
  for (let i=0;i<2;i++) {
    const position = i ? side : front, speed = i ? across : along;
    const extent = i ? halfWidth : halfLength;
    if (Math.abs(speed) < 1e-6) {
      if (Math.abs(position) > extent) return Infinity;
      continue;
    }
    const a = (-extent - position) / speed, b = (extent - position) / speed;
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
    if (leave < enter) return Infinity;
  }
  return enter;
}

/** A parked or wrecked body is an obstacle to walk around, not a driver whose
 * right of way can clear. Moving traffic, even briefly stopped, keeps priority. */
export function parkedVehicleObstacle(car) {
  const velocity = actorVelocity(car);
  return Math.hypot(velocity.x, velocity.z) < .25 &&
    (car.destroyed || car.burning || !car.driver && !car.npcDriver);
}

/** Continuous swept intervals catch a crossing between simulation ticks. The
 * modest horizon prevents yielding to a distant pedestrian on the pavement.
 * This is awareness only: collision geometry remains the authored footprint. */
export function crossingConflict(car, actor, halfWidth, halfLength, horizon = 1.8) {
  const fx = -Math.sin(car.heading), fz = -Math.cos(car.heading);
  const dx = actor.x - car.x, dz = actor.z - car.z;
  const forward = dx * fx + dz * fz, side = dx * fz - dz * fx;
  if (forward <= 0 || forward > 60) return false;
  const a = actorVelocity(actor), c = actorVelocity(car);
  const vx = a.x - c.x, vz = a.z - c.z;
  let enter = 0, leave = horizon;
  for (const [position, velocity, extent] of [
    [forward, vx * fx + vz * fz, halfLength],
    [side, vx * fz - vz * fx, halfWidth],
  ]) {
    if (Math.abs(velocity) < 1e-6) {
      if (Math.abs(position) > extent) return false;
      continue;
    }
    const t0 = (-extent - position) / velocity, t1 = (extent - position) / velocity;
    enter = Math.max(enter, Math.min(t0, t1));
    leave = Math.min(leave, Math.max(t0, t1));
    if (leave < enter) return false;
  }
  return leave >= enter;
}

/** Gentle time headway behind moving queues; no extra acceleration allowance
 * for oncoming/crossing vehicles, signals or people. */
export function followingSpeed(cruise, speed, gap, leaderSpeed = 0) {
  if (!Number.isFinite(gap)) return Math.max(0, finite(cruise));
  if (gap <= 0) return 0;
  const brakingLimit = Math.sqrt(gap * 6 + Math.max(0, leaderSpeed) ** 2);
  const headwayLimit = Math.max(0, leaderSpeed) + (gap - Math.max(2, finite(speed) * 1.1)) * .9;
  return Math.max(0, Math.min(finite(cruise), brakingLimit, Math.max(0, headwayLimit)));
}
