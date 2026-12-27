import { Bone, Quaternion } from 'three';

// A brief acknowledgement on entering a pedestrian's forward field. Restore
// the unmodified pose before the next mixer sample, including sparse updates.
export class PedestrianGlance {
  private readonly base = new Quaternion();
  private layered = false;
  private angle = 0;
  private remaining = 0;
  private armed = true;

  private readonly head: Bone;
  private readonly seed: number;

  constructor(head: Bone, seed: number) { this.head = head; this.seed = seed; }

  restore() {
    if (this.layered) this.head.quaternion.copy(this.base);
    this.layered = false;
  }

  sample(dx:number, dz:number, yaw:number, dt:number, reset:boolean, enabled:boolean, crossingYaw?:number) {
    if (reset || !enabled) {
      this.angle = this.remaining = 0;
      this.armed = true;
      return;
    }
    if (dt > 0 && crossingYaw!==undefined) {
      // The traffic observation takes precedence over a nearby player. A
      // short clear sample eases back to neutral without starting a new look.
      this.remaining=0;
      const target=Number.isFinite(crossingYaw) ? Math.max(-.47,Math.min(.47,crossingYaw)) : 0;
      this.angle += (target-this.angle)*(1-Math.exp(-dt*(target ? 12 : 6)));
    } else if (dt > 0) {
      const distanceSq = dx*dx + dz*dz;
      const offset = Math.atan2(dx,dz) - yaw;
      const facing = Math.cos(offset);
      if (distanceSq > 36) this.armed = true;
      if (this.armed && distanceSq < 16 && distanceSq > .49 && facing > .35) {
        this.remaining = .68 + (this.seed % 11) * .049;
        this.armed = false;
      }
      this.remaining = Math.max(0, this.remaining - dt);
      const target = this.remaining && facing > .12 && distanceSq > .25 && distanceSq < 25
        ? Math.sin(offset) * .46 : 0;
      this.angle += (target - this.angle) * (1 - Math.exp(-dt * (target ? 9 : 6)));
    }
    if (Math.abs(this.angle) < .001) return;
    this.base.copy(this.head.quaternion);
    this.head.rotateY(this.angle);
    this.layered = true;
  }
}
