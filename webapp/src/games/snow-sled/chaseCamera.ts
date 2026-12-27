import * as THREE from 'three';
import type { SnowRoute, SnowSledFrame } from './contracts';
const damping = (rate: number, seconds: number) => 1 - Math.exp(-rate * Math.max(0, Math.min(.1, seconds)));
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
export class SnowChaseCamera {
  readonly camera = new THREE.PerspectiveCamera(61, 1, .12, 540);
  private target = new THREE.Vector3();
  private desired = new THREE.Vector3();
  private initialized = false;
  private lateral = 0;
  private projectionPoint = new THREE.Vector3();
  resize(width: number, height: number) {
    this.camera.aspect = Math.max(.3, Math.min(4, width / Math.max(1, height)));
    // In landscape, retain the same vertical chase framing; a little wider view.
    this.camera.fov = this.camera.aspect > 1.1 ? 64 : 61;
    this.camera.updateProjectionMatrix();
  }
  reset() { this.initialized = false; this.lateral = 0; }
  update(route: SnowRoute, frame: SnowSledFrame, seconds: number) {
    const d = clamp(frame.distance, 0, route.length);
    if (!this.initialized) this.lateral = frame.lateral;
    else this.lateral += (frame.lateral - this.lateral) * damping(5, seconds);
    const get = (s: number, lat: number) => {
      const limited = clamp(s, 0, route.length);
      const width = route.widthAt(limited);
      const point = route.sample(limited, clamp(lat, -width * .35, width * .35));
      // Extrapolate just the camera at open ends, not the player or physical route.
      const remainder = s - limited;
      return { x:point.x + point.tangentX * remainder, y:point.y + point.slope * remainder, z:point.z + point.tangentZ * remainder };
    };
    const speedFactor = clamp(frame.speed / 25, 0, 1);
    const behind = get(d - 12.8 - 2.2 * speedFactor, this.lateral * .72);
    const ahead = get(d + 20 + 6 * speedFactor, this.lateral * .3);
    const near = get(d, frame.lateral);
    this.desired.set(behind.x, Math.max(behind.y + 6.3 + .55 * speedFactor, near.y + 1.35), behind.z);
    const aimX = ahead.x, aimY = ahead.y + 1.05, aimZ = ahead.z;
    if (!this.initialized) {
      this.camera.position.copy(this.desired); this.target.set(aimX, aimY, aimZ); this.initialized = true;
    } else {
      this.camera.position.lerp(this.desired, damping(7, seconds));
      this.target.lerp(this.desired.set(aimX, aimY, aimZ), damping(5.8, seconds));
    }
    // Anchor the actual sled/rider centre inside the bottom-safe band on grades.
    // Only pitch is adjusted; the camera position and route yaw remain continuous.
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld(true);
    this.projectionPoint.set(near.x,near.y+.36+Math.max(0,frame.heightOffset??0),near.z).project(this.camera);
    if (this.projectionPoint.y < -.46 || this.projectionPoint.y > -.18) {
      const playerHoriz=Math.hypot(near.x-this.camera.position.x,near.z-this.camera.position.z);
      const targetHoriz=Math.hypot(this.target.x-this.camera.position.x,this.target.z-this.camera.position.z);
      if(playerHoriz>1 && targetHoriz>1) {
        const playerPitch=Math.atan2(near.y+.36+Math.max(0,frame.heightOffset??0)-this.camera.position.y,playerHoriz);
        const correctedPitch=playerPitch-Math.atan(-.37*Math.tan(THREE.MathUtils.degToRad(this.camera.fov)/2));
        this.target.y=this.camera.position.y+Math.tan(correctedPitch)*targetHoriz;
        this.camera.lookAt(this.target);
        this.camera.updateMatrixWorld(true);
      }
    }
    return this.camera;
  }
}
