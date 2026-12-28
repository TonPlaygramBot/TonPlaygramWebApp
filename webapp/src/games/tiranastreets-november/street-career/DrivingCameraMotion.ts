import { MathUtils } from 'three';

type VehicleSample = { x:number; z:number; heading:number; speed:number };

// Exterior view only. Sample actual vehicle motion, never stick motion. The
// camera boom remains subject to FollowCamera's wall, ground and recovery casts.
export class DrivingCameraMotion {
  private key = '';
  private x = 0;
  private z = 0;
  private heading = 0;
  private speed = 0;
  private yawRate = 0;
  private load = 0;
  trail = 0;
  lead = 0;
  pitch = 0;
  extraFov = 0;

  reset() {
    this.key = '';
    this.yawRate = this.load = this.trail = this.lead = this.pitch = this.extraFov = 0;
  }

  sample(key:string, car:VehicleSample, yaw:number, dt:number, strength:number) {
    const delta = car.heading - this.heading;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    if (dt === 0 && this.key === key && strength > 0) return;
    if (key !== this.key || !(dt > 0 && dt <= .15) || strength <= 0 ||
        car.speed <= 0 || Math.abs(turn) > .5 ||
        Math.hypot(car.x-this.x, car.z-this.z) > 10 + Math.abs(car.speed)*dt) {
      this.reset();
    } else {
      this.yawRate = MathUtils.damp(this.yawRate, MathUtils.clamp(turn/dt, -1.5, 1.5), 10, dt);
      this.load = MathUtils.damp(this.load, MathUtils.clamp((car.speed-this.speed)/dt, -10, 10), 8, dt);
    }
    this.key = key;
    this.x = car.x;
    this.z = car.z;
    this.heading = car.heading;
    this.speed = car.speed;
    const scale = MathUtils.clamp(strength*2, 0, 1);
    const pace = MathUtils.smoothstep(car.speed, 3, 38);
    // Give the player full control while orbiting the car manually.
    const forward = MathUtils.smoothstep(Math.cos(yaw-car.heading), .7, .99);
    const weight = scale * MathUtils.smoothstep(car.speed, 1, 12) * forward;
    this.trail = weight * this.yawRate * .082;
    this.lead = weight * this.yawRate * .038;
    this.pitch = weight * (.028*pace + this.load*.002);
    this.extraFov = scale * pace * 4;
  }
}
