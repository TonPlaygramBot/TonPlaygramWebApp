// A render deadline and the elapsed time of an animation are different clocks.
// Keep the fractional part of a refresh period when the display is faster than
// the selected FPS. A late tab resumes once, never by replaying missed draws.
export function createArenaFramePacer() {
  let previous;
  let period;
  let due;

  return {
    reset() {
      previous = undefined;
    },
    // null skips a draw. Zero is a valid first frame, including after reset.
    take(now, interval, maxElapsed) {
      if (!Number.isFinite(now)) return null;
      const target = Number.isFinite(interval) && interval > 0 ? interval : 1000 / 60;
      if (previous === undefined) {
        previous = now;
        period = target;
        due = now + target;
        return 0;
      }
      if (now <= previous) return null;
      if (period !== target) {
        period = target;
        due = previous + target;
      }
      // RAF timestamps can be quantised. Keep this tolerance out of the
      // elapsed time so advancing the clock never speeds up animation.
      const slack = Math.min(.5, target / 10);
      if (now + slack < due) return null;
      const elapsed = now - previous;
      previous = now;
      due = (now + slack >= due + target ? now : due) + target;
      const limit = Number.isFinite(maxElapsed) && maxElapsed > 0 ? maxElapsed : 3 * target;
      return Math.min(elapsed, limit);
    }
  };
}
