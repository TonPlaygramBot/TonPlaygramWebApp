// Only the local free table uses this failsafe. The solver's regular motion
// predicate still decides when to score. A stalled solver can report nonzero
// velocity forever, so measure actual progress in solver ticks, not wall time.
type ShotBall = { active: boolean; pos: { x: number; y: number }; lift?: number };
export function createMotionStallGuard(timeoutMs: number, tickMs: number) {
  const last = new Map<ShotBall, [number, number, number]>();
  let shot: number | null = null;
  let idleSteps = 0;
  const limit = timeoutMs / tickMs;
  return {
    step(start: number, balls: ShotBall[], ticks = 1) {
      if (shot !== start) {
        last.clear();
        shot = start;
        idleSteps = 0;
      }
      let changed = false;
      for (const ball of balls) {
        if (!ball.active) {
          if (last.delete(ball)) changed = true;
          continue;
        }
        const { x, y } = ball.pos;
        const z = ball.lift ?? 0;
        const recorded = last.get(ball);
        if (!recorded) {
          last.set(ball, [x, y, z]);
          changed = true;
        } else if (recorded[0] !== x || recorded[1] !== y || recorded[2] !== z) {
          recorded[0] = x;
          recorded[1] = y;
          recorded[2] = z;
          changed = true;
        }
      }
      idleSteps = changed ? 0 : idleSteps + ticks;
    },
    stalled(start: number) {
      return start === shot && idleSteps + 1e-7 >= limit;
    }
  };
}
