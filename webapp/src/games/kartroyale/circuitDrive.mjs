// Local VS AI only. Both sides share the same power curve. Above the launch
// band the motor tapers off so a well-timed boost still makes a real pass.
export const CIRCUIT_PACE = Object.freeze({cruise:36, turbo:47});
const clamp = value => Math.min(1, Math.max(0, value));

export function circuitPower(speed, turbo, sprinter) {
  const rolling = clamp((speed - 9) / 26);
  return (turbo ? 35 - rolling * 3 : 26 - rolling * 4) + (sprinter ? 2 : 0);
}

// Leave the stick's raw value on the rack for the front wheels. At speed,
// reduce small corrections without sacrificing full lock. A decreasing
// turning radius under braking lets the driver finish a hairpin on the road.
export function circuitSteering(r, handling, drifting) {
  const speed = Math.abs(r.speed);
  if (!speed || !r.steering) return 0;
  const fast = clamp((speed - 11) / 24);
  const lock = Math.abs(r.steering);
  const trail = r.braking ? .17 * (1 - fast) : 0;
  const gain = drifting ? 1.68 : 1.52 + trail;
  const rack = r.steering * (1 - fast * .38 * (1 - lock));
  const rate = gain * handling / (1 + Math.max(0, speed - 17) * (drifting ? .022 : .039));
  return -rack * rate * clamp(speed / 8) * Math.sign(r.speed);
}
