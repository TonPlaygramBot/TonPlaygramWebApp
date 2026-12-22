type Point = { x: number; z: number };
type Rink = { w: number; h: number; goalW: number };

/** The mesh is also the collider. Pointer and network events only update
 * its destination. Velocities use the same units per 60 Hz frame as the puck. */
export function createMalletMotion(
  position: Point, field: Rink, malletRadius: number, puckRadius: number, maxSpeed: number
) {
  const radius = malletRadius + puckRadius;
  const side = field.w / 2 - puckRadius;
  const end = field.h / 2 - puckRadius;
  const maxStep = radius * 0.4;
  const target = { x: position.x, z: position.z };
  let vx = 0, vz = 0, touching = false;

  function reset(x: number, z: number) {
    target.x = position.x = x;
    target.z = position.z = z;
    vx = vz = 0;
    touching = false;
  }

  function move(frameScale: number) {
    if (!Number.isFinite(frameScale) || frameScale <= 0) return;
    const dx = target.x - position.x, dz = target.z - position.z;
    const distance = Math.hypot(dx, dz);
    // Keep each step well inside the combined radii, even on a full-width
    // drag. Once in contact the mallet cannot outrun the puck it pushes.
    const step = Math.min(maxStep, maxSpeed * frameScale * (touching ? 1 : 2));
    const fraction = distance > step ? step / distance : 1;
    vx = dx * fraction / frameScale;
    vz = dz * fraction / frameScale;
    position.x += dx * fraction;
    position.z += dz * fraction;
  }

  function strike(puck: Point, velocity: Point) {
    const dx = puck.x - position.x, dz = puck.z - position.z;
    const distance = Math.hypot(dx, dz);
    if (distance >= radius) {
      // Require one clear movement step before arming another impact.
      if (distance > radius + maxStep) touching = false;
      return false;
    }

    const rx = vx - velocity.x, rz = vz - velocity.z;
    // A reset or a resync can leave the two centres coincident.
    let nx = dx, nz = dz;
    if (distance === 0) {
      nx = rx;
      nz = rz;
      if (!nx && !nz) nz = position.z < 0 ? 1 : -1;
    }
    const length = distance || Math.hypot(nx, nz);
    nx /= length;
    nz /= length;
    puck.x = position.x + nx * radius;
    puck.z = position.z + nz * radius;

    const closing = rx * nx + rz * nz;
    const fresh = closing > 0 && !touching;
    if (closing > 0) {
      // Reflect only the approaching component, retaining tangential motion.
      velocity.x += 2 * closing * nx;
      velocity.z += 2 * closing * nz;
      const speed = Math.hypot(velocity.x, velocity.z);
      if (speed > maxSpeed) {
        velocity.x *= maxSpeed / speed;
        velocity.z *= maxSpeed / speed;
      }
      touching = true;
    }

    // If the puck is pinned, the mallet must yield to the solid rail.
    // Otherwise the next tick repeatedly bounces the same trapped puck.
    if (Math.abs(puck.x) > side) {
      const limit = Math.sign(puck.x) * side;
      position.x -= puck.x - limit;
      puck.x = limit;
      velocity.x = 0;
    }
    if (Math.abs(puck.z) > end && Math.abs(puck.x) > field.goalW / 2 - puckRadius) {
      const limit = Math.sign(puck.z) * end;
      position.z -= puck.z - limit;
      puck.z = limit;
      velocity.z = 0;
    }
    return fresh;
  }

  return { target, reset, move, strike };
}

/** Only the two end openings score. Every corner is a solid rail. */
export function resolveAirHockeyRails(position: Point, velocity: Point, field: Rink, radius: number) {
  const side = field.w / 2 - radius;
  const end = field.h / 2 - radius;
  let bounced = false;
  let post = false;
  if (Math.abs(position.x) > side) {
    const direction = Math.sign(position.x);
    position.x = direction * side;
    velocity.x = -direction * Math.abs(velocity.x);
    bounced = true;
  }
  if (Math.abs(position.z) > end) {
    if (Math.abs(position.x) <= field.goalW / 2 - radius) {
      return position.z < 0 ? 'north-goal' : 'south-goal';
    }
    // A puck whose edge overlaps the open goal mouth hits the collar.
    // This classifies the existing end-bumper bounce, not a new collision.
    post = Math.abs(position.x) < field.goalW / 2 + radius;
    const direction = Math.sign(position.z);
    position.z = direction * end;
    velocity.z = -direction * Math.abs(velocity.z);
    bounced = true;
  }
  return post ? 'post' : bounced ? 'rail' : null;
}
