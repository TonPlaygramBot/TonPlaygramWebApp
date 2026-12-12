// One rhythm contest per street marker. The finale keeps its own call/response.
export const winningGround = .76;
export const beatStart = .6;
export const beatEnd = .94;

export function startClash() {
  return {
    active: false, started: false, ground: .46, phase: 0, window: false,
    pressed: false, answered: false, combo: 0, call: 0, counter: 0, broken: 0
  };
}

// Holding builds steady momentum. Answering each drum with a fresh tap
// cancels that counter and adds a fraction of this objective's work.
export function stepClash(s, input, near, stop, dt) {
  const c = s.clash;
  const pressed = input.actionTap || (input.action && !c.pressed);
  c.pressed = !!input.action;
  c.active = !!near;
  c.call = Math.max(0, c.call - dt);
  c.counter = Math.max(0, c.counter - dt);
  c.broken = Math.max(0, c.broken - dt);
  if (!near) {
    c.phase = 0;
    c.window = c.answered = false;
    c.combo = 0;
    // Walking away forfeits the lead, but keeps completed objective work.
    c.ground += (.46 - c.ground) * (1 - Math.exp(-dt * 1.8));
    return;
  }
  const acting = input.action && !s.stagger && !c.broken;
  const prior = c.phase;
  c.phase += dt / (1.28 - .065 * s.stage);
  if (prior < beatStart && c.phase >= beatStart && !c.broken) s.events.push('clashBeat');
  if (acting) {
    c.started = true;
    c.ground = Math.min(1, c.ground + dt * (.203 + .006 * s.stage));
    s.progress = Math.min(stop.hold, s.progress + dt);
    if (pressed && !c.answered && c.phase >= beatStart && prior < beatEnd) {
      c.answered = true;
      c.call = .58;
      c.combo++;
      c.ground = Math.min(1, c.ground + .23);
      s.progress = Math.min(stop.hold, s.progress + stop.hold * (c.combo > 1 ? .55 : .45));
      s.events.push('clashCall');
    }
  }
  if (c.phase >= 1) {
    c.phase -= 1;
    if (!c.answered && !c.broken) {
      c.combo = 0;
      c.counter = .58;
      s.events.push('clashCounter');
      if (c.started) c.ground = Math.max(0, c.ground - .145 - .007 * s.stage);
      if (!c.ground) {
        c.broken = 1.1;
        c.started = false;
        c.ground = .32;
        s.progress *= .5;
        s.events.push('clashBreak');
      }
    }
    c.answered = false;
  }
  c.window = !c.broken && !c.answered && c.phase >= beatStart && c.phase < beatEnd;
}
