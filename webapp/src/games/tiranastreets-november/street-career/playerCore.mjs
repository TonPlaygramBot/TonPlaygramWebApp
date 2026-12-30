export const MOTOR = Object.freeze({
  walk: 3.1,
  run: 6.2,
  sprint: 10,
  crouch: 2.2,
  accel: 25,
  brake: 32,
  gravity: 21,
  jumpSpeed: 6.2,
  standing: 1.78,
  crouched: 1.08,
  eye: 1.62,
  crouchEye: 0.94,
  radius: 0.34,
  step: 0.28,
  coyote: 0.09,
  buffer: 0.18,
  fallSafe: 8,
  fallDamage: 5,
  sprintDrain: 12,
  recovery: 26,
  kickCost: 20
});
// Local Battle Royale only: quicker foot controls without changing jump,
// stairs, crouch clearance, collision or saved settings.
export const ROYALE_FOOT_MOTION=Object.freeze({run:7.3,sprint:11.4,crouch:2.2,accel:38,brake:44});
const approach = (a, b, d) => (a < b ? Math.min(b, a + d) : Math.max(b, a - d));
// Only the tail of a descent may queue a jump. Ground/coyote presses still
// take precedence; rising or distant airborne presses cannot become jumps.
export function jumpBlockedReason(body, now, floorGap) {
  if (body.crouched) return 'Stand before jumping';
  if (body.grounded || now - body.groundAt <= MOTOR.coyote) return '';
  if (!Number.isFinite(floorGap) || !Number.isFinite(body.vy) || body.vy >= 0) return 'In the air';
  const queueWindow = MOTOR.buffer - 0.04; // leave a fixed-step margin after landing
  const reachableGap = -body.vy * queueWindow + MOTOR.gravity * queueWindow * queueWindow / 2;
  return floorGap <= Math.min(0.85, reachableGap) ? '' : 'In the air';
}

export function createBody(yaw = 0) {
  return {
    y: 0.08,
    vy: 0,
    vx: 0,
    vz: 0,
    travelX: 0,
    travelZ: 0,
    yaw,
    pitch: 0,
    height: MOTOR.standing,
    eye: MOTOR.eye,
    grounded: true,
    groundAt: 0,
    jumpUntil: -1,
    landUntil: 0,
    crouched: false,
    crouchWanted: false,
    stamina: 100,
    gait: 0,
    locomotion: 'idle',
    combat: 'unarmed',
    interaction: 'free',
    action: null,
    combo: 0,
    aim: false,
    guard: false,
    sprint: false,
    recoil: 0,
    wall: 1,
    notice: '',
    focus: null,
    seen: {},
    tutorial: [],
    lastHealth: 100
  };
}
export function cancelActions(p, b) {
  if (b.action?.kind === 'vault') {
    b.grounded = false;
    b.vy = 0;
    b.groundAt = -1;
  }
  b.action = null;
  b.aim = false;
  b.guard = false;
  b.sprint = false;
  if (b.lawnSkid) b.lawnSkid=0;
  b.jumpUntil = -1;
  b.vx = 0;
  b.vz = 0;
  b.travelX = b.travelZ = 0;
  p.reloadAt = 0;
  p.speed = 0;
  b.combat = p.weapon ? 'ready' : 'unarmed';
  b.interaction = p.health <= 0 ? 'dead' : p.aircraftId ? 'flying' : p.carId ? 'driving' : 'free';
}
export function stepMotor(state, p, b, intent, dt, world, emit, damage, lawnSaturation=0) {
  b.yaw = intent.yaw;
  b.pitch = intent.pitch;
  p.heading = b.yaw;
  if (b.interaction !== 'free') {
    if (b.lawnSkid) b.lawnSkid=0;
    b.vx = b.vz = 0;
    b.travelX = b.travelZ = 0;
    return;
  }
  const now = state.elapsed;
  if (b.crouchWanted !== b.crouched) {
    if (b.crouchWanted) {
      b.crouched = true;
      emit('crouch');
    } else if (world.clearance({ ...p, y: b.y }, MOTOR.standing)) {
      b.crouched = false;
      b.notice = '';
    } else b.notice = 'Not enough room to stand.';
  }
  b.height = b.crouched ? MOTOR.crouched : MOTOR.standing;
  b.eye = Math.min(
    b.height - 0.1,
    approach(b.eye, b.crouched ? MOTOR.crouchEye : MOTOR.eye, dt * 4)
  );
  const l = Math.max(1, Math.hypot(intent.x, intent.y)),
    m = Math.min(1, Math.hypot(intent.x, intent.y));
  const sprint =
    (intent.fast || b.sprint) &&
    m > 0.2 &&
    !b.crouched &&
    !b.aim &&
    !b.guard &&
    b.stamina > 1;
  const motion=state.mode==='royale-local-3d'?ROYALE_FOOT_MOTION:MOTOR;
  // Only a fast plant loses traction. Reduce control authority BEFORE
  // the capsule sweep; never add a post-collision drift or a random fall.
  const freeStride=(lawnSaturation || b.lawnSkid) && state.mode==='solo' && b.grounded &&
    !b.aim && !b.guard && !intent.fire && !b.action && !b.crouched;
  const gripLoss=freeStride && (sprint && m*MOTOR.sprint>MOTOR.run || p.speed>MOTOR.run+.1) ?
    Math.min(1,Math.max(0,(p.speed-MOTOR.walk)/(MOTOR.run-MOTOR.walk)))*lawnSaturation : 0;
  const speed = b.crouched ? motion.crouch : sprint ? motion.sprint : motion.run;
  const vx =
      ((Math.cos(b.yaw) * intent.x - Math.sin(b.yaw) * intent.y) * speed) / l,
    vz =
      ((-Math.sin(b.yaw) * intent.x - Math.cos(b.yaw) * intent.y) * speed) / l;
  // Bound the planar velocity change, not each axis separately. The same
  // thumb travel then accelerates and stops equally quickly at any heading.
  const dx = vx - b.vx,
    dz = vz - b.vz,
    delta = Math.hypot(dx, dz),
    maxDelta = (m ? motion.accel : motion.brake) * dt * (1-.46*gripLoss);
  if (delta <= maxDelta) {
    b.vx = vx;
    b.vz = vz;
  } else {
    const t = maxDelta / delta;
    b.vx += dx * t;
    b.vz += dz * t;
  }
  const oldX = p.x,
    oldZ = p.z,
    q = { x: p.x, y: b.y, z: p.z };
  world.move(q, b.vx * dt, b.vz * dt, b.height, b.grounded ? MOTOR.step : 0);
  p.x = q.x;
  p.z = q.z;
  b.y = q.y;
  // Pose follows the displacement the collision solver actually allowed.
  // Keep the motor velocity separate so collision does not alter input intent.
  b.travelX = (p.x - oldX) / dt;
  b.travelZ = (p.z - oldZ) / dt;
  p.speed = Math.hypot(p.x - oldX, p.z - oldZ) / dt;
  if (gripLoss || b.lawnSkid) {
    // The body braces most during an abrupt stop or a turn. A blocked
    // capsule stops the skid immediately; standing against a wall cannot
    // build a delayed release. Never disturb the camera or aiming ray.
    const demand=gripLoss*(.14+.86*Math.min(1,delta/MOTOR.run));
    const old=b.lawnSkid||0;
    // Paving restores normal grip immediately. Ease only the wrists and
    // stride back over several frames, with no drag on the controls.
    const brace=old+(demand-old)*-Math.expm1(-dt*(demand>old ? 23 : 14));
    b.lawnSkid=freeStride && p.speed>MOTOR.walk && brace>.001 ? brace : 0;
  }
  b.gait += p.speed * dt * 2.6;
  if (sprint && p.speed > 1) {
    b.stamina = Math.max(0, b.stamina - MOTOR.sprintDrain * dt);
    emit('sprint');
  } else if (b.combat !== 'melee' && !b.guard)
    b.stamina = Math.min(100, b.stamina + MOTOR.recovery * dt);
  if (b.stamina < 1) b.sprint = false;
  const floor = world.surface(p.x, p.z, b.y + 0.015);
  if (b.y <= floor + 0.015 && b.vy <= 0) {
    b.grounded = true;
    b.groundAt = now;
  } else b.grounded = false;
  if (b.jumpUntil >= now && now - b.groundAt <= MOTOR.coyote && !b.crouched) {
    b.vy = MOTOR.jumpSpeed;
    b.grounded = false;
    b.jumpUntil = -1;
    b.groundAt = -100;
    emit('jump');
  }
  if (!b.grounded) {
    const previous = b.y,
      fallSpeed = b.vy;
    b.vy -= MOTOR.gravity * dt;
    b.y += b.vy * dt;
    if (b.vy > 0 && !world.clearance({ ...p, y: b.y }, b.height)) {
      b.y = previous;
      b.vy = 0;
    }
    const landing = world.surface(p.x, p.z, previous + 0.02);
    if (b.y <= landing && b.vy <= 0) {
      b.y = landing;
      b.vy = 0;
      b.grounded = true;
      b.groundAt = now;
      b.landUntil = now + 0.16;
      emit('land');
      if (fallSpeed < -MOTOR.fallSafe)
        damage((-fallSpeed - MOTOR.fallSafe) * MOTOR.fallDamage);
    }
  }
  b.locomotion = !b.grounded
    ? b.vy > 0
      ? 'jump'
      : 'fall'
    : now < b.landUntil
      ? 'land'
      : b.crouched
        ? p.speed > 0.15
          ? 'crouch-walk'
          : 'crouch'
        : p.speed < 0.15
          ? 'idle'
          : sprint
            ? 'sprint'
            : p.speed < 2.3
              ? 'walk'
              : 'run';
  if (p.speed > 0.3) emit('move');
  b.recoil = approach(b.recoil, 0, dt * 2.8);
}
