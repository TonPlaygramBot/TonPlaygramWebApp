// Releases belong only to the current stroke. Set-up, movement and replay
// can all change the shot between a touch ending and the next frame.
export function releaseSnookerShot({ fire, power }) {
  if (typeof fire !== 'function' || !Number.isFinite(power) || power <= 0) return false;
  return fire(power) !== false;
}
