import * as THREE from 'three';
import { BALL_RADIUS, type MatchState } from './engine';

const HISTORY = 16;
const MAX_VISUAL_LAG = BALL_RADIUS;

/** Presentation only: never changes a match snapshot, input or contact result.
 * Keep camera guides aligned with the shown ball, but do not smear a ball
 * across a racket strike, a bounce, a net collision or a replay seek. */
export class BallVisualMotion {
  private valid = false;
  private clockSeen = false;
  private readonly centre = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly spinAxis = new THREE.Vector3();
  private readonly samples = Array.from({ length: HISTORY },
    () => ({ at: 0, position: new THREE.Vector3() }));
  private count = 0;
  private next = 0;
  private time = 0;
  private phaseAt = 0;
  private rally = 0;
  private bounces = 0;
  private netTouch = false;
  private last = 0;
  private serve = false;
  private vz = 0;
  private smooth = false;
  private delta = 0;
  reset() {
    this.valid = this.clockSeen = false;
    this.count = this.next = 0;
    this.delta = 0;
  }

  place(s: MatchState, dt: number, smooth: boolean, output: THREE.Vector3) {
    const b = s.ball;
    const elapsed = s.time - this.time;
    // The ordinary net rebound reverses vz without setting netTouch.
    const segmentBreak = !this.valid || s.phase !== 'rally' ||
      s.phaseAt !== this.phaseAt || s.rally !== this.rally ||
      b.bounces !== this.bounces || b.last !== this.last ||
      b.netTouch !== this.netTouch || b.serve !== this.serve ||
      b.vz * this.vz < 0 || elapsed < 0 || elapsed > .15 ||
      smooth !== this.smooth;
    this.target.set(b.x, b.y, b.z);
    if (segmentBreak || !smooth || dt <= 0) this.centre.copy(this.target);
    else {
      this.centre.lerp(this.target, 1 - Math.exp(-Math.min(dt,.06) * 22));
      // Long drag/held snapshots must not make the displayed ball lag a
      // metre behind its authoritative contact. Limit residual error to
      // one live visibility radius, without changing the underlying ball.
      const error = this.centre.distanceTo(this.target);
      if (error > MAX_VISUAL_LAG)
        this.centre.lerp(this.target, 1 - MAX_VISUAL_LAG / error);
    }
    if (segmentBreak) this.count = this.next = 0;
    this.valid = s.phase === 'rally';
    const moving = s.phase === 'rally' || s.phase === 'toss' ||
      s.phase === 'fault' || s.phase === 'point' || s.phase === 'over';
    this.delta = this.clockSeen && moving && elapsed > 0 && elapsed <= .15 &&
      smooth === this.smooth ? Math.min(.06, elapsed) : 0;
    this.clockSeen = true;
    this.time = s.time;
    this.phaseAt = s.phaseAt;
    this.rally = s.rally;
    this.bounces = b.bounces;
    this.last = b.last;
    this.netTouch = b.netTouch;
    this.serve = b.serve;
    this.vz = b.vz;
    this.smooth = smooth;
    return output.copy(this.centre);
  }

  turn(ball: THREE.Object3D, s: MatchState) {
    const { vx, vz, spin, y, vy } = s.ball;
    const speed = Math.hypot(vx, vz);
    if (!this.delta || speed < .01) return;
    // Roll about the perpendicular horizontal axis; slice reverses the
    // airborne spin. Limit *visual* frequency to keep the felt seam readable.
    const grounded = y <= BALL_RADIUS + 1e-6 && vy === 0;
    const rate = grounded ? Math.min(38, speed / BALL_RADIUS) :
      Math.min(36, 10 + speed * .9 + Math.abs(spin) * 13) * (spin < 0 ? -1 : 1);
    this.spinAxis.set(vz / speed, 0, -vx / speed);
    ball.rotateOnWorldAxis(this.spinAxis, rate * this.delta);
  }

  observe(position: THREE.Vector3) {
    if (!this.valid) return;
    if (this.count) {
      const last = this.samples[(this.next + HISTORY - 1) % HISTORY];
      if (last.at === this.time) {
        last.position.copy(position);
        return;
      }
    }
    const sample = this.samples[this.next];
    sample.at = this.time;
    sample.position.copy(position);
    this.next = (this.next + 1) % HISTORY;
    this.count = Math.min(HISTORY, this.count + 1);
  }

  /** Sample only already shown positions from this flight segment.
   * Do not invent a backwards path using the new post-contact velocity. */
  past(lag: number, output: THREE.Vector3) {
    if (!this.valid || this.count < 2 || !(lag > 0)) return false;
    const at = this.time - lag;
    for (let i = 1; i < this.count; i++) {
      const newer = this.samples[(this.next + HISTORY - i) % HISTORY];
      const older = this.samples[(this.next + HISTORY - i - 1) % HISTORY];
      if (at >= older.at && at <= newer.at && newer.at > older.at) {
        output.copy(older.position).lerp(newer.position,
          (at - older.at) / (newer.at - older.at));
        return true;
      }
    }
    return false;
  }
}

/** Enlarged ball is for visibility only; its visible shell must still rest
 * on the court rather than passing through it at the bounce. */
export function visibleBallFloor(position: THREE.Vector3, scale: number) {
  position.y = Math.max(position.y, BALL_RADIUS * scale);
}
