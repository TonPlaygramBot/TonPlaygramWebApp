/** A short, optional launch on the local starting grid. Holding Gas as usual
 * still gives the normal start; only a fresh press on 1 can earn the assist. */
export function createGridLaunch() {
  let held = false, timed = false, duration = 0, consumed = false;
  let throttle = 0;
  return {
    step(remaining, dt, input) {
      if (consumed || remaining <= 0 || !Number.isFinite(dt) || dt <= 0) return;
      const gas = input.throttle === true && !input.brake && !input.reverse;
      const elapsed = Math.min(remaining, dt, .1);
      throttle += (Number(gas) - throttle) * (1 - Math.exp(-14 * elapsed));
      if (gas && !held) {
        timed = remaining <= 1 + 1e-8;
        duration = 0;
      }
      if (gas && timed) duration += elapsed;
      if (!gas) { timed = false; duration = 0; }
      held = gas;
    },
    cancelHold() {
      held = timed = false;
      duration = throttle = 0;
    },
    take(input, wet = false) {
      if (consumed) return 0;
      consumed = true;
      return timed && duration >= .22 && input.throttle === true && !input.brake &&
        !input.reverse && !input.boost && !input.recover ? (wet ? .24 : .38) : 0;
    },
    get throttle() { return throttle; },
    get early() { return held && !timed; },
    get staged() { return timed && duration >= .22; },
  };
}
