export const tick = 1 / 60;
const maxSteps = 9;

// The accumulator survives pause without adding suspended wall time.
// Never clear queued controls until at least one simulation tick ran.
export function fixedClock() {
  let remainder = 0;
  return (seconds, simulate) => {
    remainder += Math.min(maxSteps * tick, Math.max(0, seconds));
    const n = Math.min(maxSteps, Math.floor((remainder + 1e-10) / tick));
    remainder = Math.max(0, remainder - n * tick);
    for (let i = 0; i < n; i++) simulate(tick);
    return n;
  };
}
