// Preserve the last supporting foot as the balance layer takes over.
// These weights belong to the simulation identity so leaving the camera
// mid-stumble cannot restart a step on a newly borrowed skeleton.
export function stepLanding(gait, running, falling, dt) {
  if (!falling) {
    gait.landing = gait.lastStride = gait.lastRun = 0;
  } else if (gait.stride > 0) {
    gait.landing = 1;
    gait.lastStride = gait.stride;
    gait.lastRun = running;
  } else {
    gait.landing = Math.max(0, gait.landing - dt/.2);
  }
}

export function visibleStride(gait, calm) {
  if (calm || !gait.landing) return gait.stride;
  const weight = gait.landing;
  return gait.lastStride*weight*weight*(3-2*weight);
}

// Keep fractional sampling time separate from the real delta passed to
// the mixer. At 50 Hz an exact 30 Hz budget should not collapse to 25 Hz.
// A new owner must receive a pose even if the scene is paused.
export function sampleRig(entry, dt, interval, urgent) {
  entry.elapsed += dt;
  entry.credit += dt;
  if (!urgent && !entry.fresh && entry.credit+1e-9 < interval) return false;
  entry.credit = interval && !urgent && !entry.fresh ?
    Math.max(0,entry.credit-Math.floor((entry.credit+1e-9)/interval)*interval) : 0;
  entry.fresh = false;
  return true;
}
