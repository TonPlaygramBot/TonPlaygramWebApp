// The existing solver stores velocity per 60 Hz tick. A 120 Hz accumulator
// makes each simulation step exactly half a legacy tick, independent of graphics FPS.
export const SNOOKER_PHYSICS_STEP_MS = 1000 / 120;
export const SNOOKER_PHYSICS_STEP_SCALE = 0.5;
export type SnookerPhysicsClock = { remainderMs: number };
export function consumeSnookerPhysicsTime(
  clock: SnookerPhysicsClock,
  elapsedMs: number
) {
  const elapsed = Number.isFinite(elapsedMs)
    ? Math.max(0, Math.min(100, elapsedMs))
    : 0;
  const available = Math.max(0, clock.remainderMs || 0) + elapsed;
  const steps = Math.min(
    12,
    Math.floor((available + 1e-7) / SNOOKER_PHYSICS_STEP_MS)
  );
  clock.remainderMs = Math.max(0, available - steps * SNOOKER_PHYSICS_STEP_MS);
  return { steps, stepScale: SNOOKER_PHYSICS_STEP_SCALE, elapsedMs: elapsed };
}

// Only the local free table uses this failsafe. The solver's regular motion
// predicate still decides when to score. A stalled solver can report nonzero
// velocity forever, so measure actual progress in solver ticks, not wall time.
type ShotBall = { active: boolean; pos: { x: number; y: number }; lift?: number };
export function createShotStallGuard(timeoutMs: number) {
  const last = new Map<ShotBall, [number, number, number]>();
  let shot: number | null = null;
  let idleSteps = 0;
  const limit = Math.ceil(timeoutMs / SNOOKER_PHYSICS_STEP_MS);
  return {
    step(start: number, balls: ShotBall[]) {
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
      idleSteps = changed ? 0 : idleSteps + 1;
    },
    stalled(start: number) {
      return start === shot && idleSteps >= limit;
    }
  };
}
