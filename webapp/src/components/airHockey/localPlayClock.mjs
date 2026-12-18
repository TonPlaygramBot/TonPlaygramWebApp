// Track active local play time rather than time spent in an overlay or in
// the background. Online matches keep their existing host and guest clocks.
export function createLocalPlayClock() {
  let resume = false, remaining = 0, serve = null;
  return {
    pause() { resume = true; },
    elapsed(ms, suspended) {
      if (suspended) {
        resume = true;
        return 0;
      }
      if (!resume) return ms;
      resume = false;
      return 0; // Drop the interval spanning the resume.
    },
    deferServe(seconds, callback) {
      remaining = seconds;
      serve = callback;
    },
    advanceServe(dt) {
      if (!serve) return false;
      remaining -= dt;
      if (remaining <= 1e-9) {
        const complete = serve;
        serve = null;
        complete();
      }
      return true; // Move the served puck starting with the following step.
    }
  };
}
