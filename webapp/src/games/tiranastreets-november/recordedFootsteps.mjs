import {turiGroundCadence} from './street-career/groundMotion.mjs';
import {MOTOR} from './street-career/playerCore.mjs';

// Measured half-strides in metres on Hija. The march blends both clips,
// whereas Career and Royale switch clips with hysteresis.
const halfStride = (name, seconds) => seconds / (2 * turiGroundCadence(1,name,seconds));
const walk = halfStride('Walk',31/30), run = halfStride('Run',19/30);

export class FootstepClock {
  constructor(march = false) {
    this.march = march;
    this.reset();
  }
  reset() {
    this.actor = undefined;
    this.progress = 0;
    this.running = false;
  }
  // Advance on simulation travel. Input speed by itself would keep playing
  // footsteps at a wall. Never replay skipped time or a district teleport.
  step(actor, time, grounded) {
    if (!grounded || !Number.isFinite(time) || !Number.isFinite(actor.x) || !Number.isFinite(actor.z)) {
      this.reset();
      return 0;
    }
    const same = this.actor === actor;
    if (same && this.time === time) return 0;
    const dt = time - this.time;
    const distance = Math.hypot(actor.x - this.x, actor.z - this.z);
    this.actor = actor;
    this.time = time;
    this.x = actor.x;
    this.z = actor.z;
    if (!same || dt <= 0 || dt > .2 || distance > 12 * dt + .08 || distance < .14 * dt) {
      this.progress = 0;
      this.running = false;
      return 0;
    }
    const speed = distance / dt;
    if (this.march) {
      const t = Math.min(1, Math.max(0, (speed - 2.2) / 3));
      const mix = t * t * (3 - 2*t);
      this.progress += Math.min(distance / (walk + (run - walk) * mix), dt * (3.6 + 1.4 * mix));
    } else {
      this.running = speed > MOTOR.walk + (this.running ? .04 : .28);
      const duration = this.running ? 19/30 : 31/30;
      this.progress += 2 * dt * turiGroundCadence(speed,this.running ? 'Run' : 'Walk',duration) / duration;
    }
    if (this.progress + 1e-8 < 1) return 0;
    this.progress = Math.max(0,this.progress-1);
    return .4 + Math.min(.36,speed*.044);
  }
}

// Only the first two slots of this existing CC0 bank contain water. See
// public/assets/tirana-streets/revolucion/audio/CREDITS.md for provenance.
export const WATER_FOLEY = '/assets/tirana-streets/revolucion/audio/street-art.mp3';
export function wetSole(take) {
  return {start:take % 2, duration:.34};
}
