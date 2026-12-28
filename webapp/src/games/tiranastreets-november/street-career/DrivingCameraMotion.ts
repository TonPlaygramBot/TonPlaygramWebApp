import { MathUtils } from 'three';
import { vehicleWeight } from './vehiclePresentation.mjs';

type VehicleSample = { x:number; z:number; heading:number; speed:number; model?:string;
  collectionVehicle?:string; racingAsset?:string; forceVehicle?:string; service?:string };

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
  private weight = 0;
  trail = 0;
  lead = 0;
  pitch = 0;
  surge = 0;
  extraFov = 0;

  reset() {
    this.key = '';
    this.yawRate = this.load = this.trail = this.lead = this.pitch = this.surge = this.extraFov = 0;
  }

  sample(key:string, car:VehicleSample, yaw:number, dt:number, strength:number) {
    if (!(strength > 0) || !(car.speed > 0)) {
      this.reset();
      return;
    }
    if (dt === 0 && this.key === key) return;
    const delta = car.heading - this.heading;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    if (key !== this.key || !(dt > 0 && dt <= .15) || Math.abs(turn) > .5 ||
        Math.hypot(car.x-this.x, car.z-this.z) > 10 + Math.abs(car.speed)*dt) {
      this.reset();
      this.weight = vehicleWeight(car);
    } else {
      // A van takes longer to settle into a bend and to unload after braking.
      const response = 1 - .4*this.weight;
      this.yawRate = MathUtils.damp(this.yawRate, MathUtils.clamp(turn/dt, -1.5, 1.5), 10*response, dt);
      this.load = MathUtils.damp(this.load, MathUtils.clamp((car.speed-this.speed)/dt, -10, 10), 8*response, dt);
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
    const blend = scale * MathUtils.smoothstep(car.speed, 1, 12) * forward;
    this.trail = blend * this.yawRate * .082;
    this.lead = blend * this.yawRate * .038;
    this.pitch = blend * (.028*pace + this.load*.002);
    // Positive acceleration draws the boom back. Braking closes the gap.
    // Keep this in the requested boom length, before all five clearance rays.
    this.surge = blend * this.load * (.028 + .012*this.weight);
    this.extraFov = scale * pace * (4 - this.weight);
  }
}
