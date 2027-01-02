import * as T from 'three';
import type { BusinessDoor } from '../../../tirana-street-life/businessDoor.mjs';
import { BusinessAttendant } from './BusinessAttendant';
import { WashBay } from './CarWash';
import { WASH_LANES } from './washFittings';
import { findBrowsingSpace, ShopCustomer } from './ShopCustomer';
import { BusinessRoom } from './BusinessRoom';
import { mechanicWork } from './garage';
import { receptionWork } from './lodging';
import { furnish } from './businessFittings';

const clamp = T.MathUtils.clamp;

// Borrow the paused club render slot, not the city's camera or simulation.
export class BusinessInterior {
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(74, 1, 0.035, 16);
  private size = new T.Vector2();
  private previousSize = new T.Vector2();
  private dirty = true;
  private dead = false;
  private room: BusinessRoom;
  private worker: BusinessAttendant;
  private customer?: ShopCustomer;
  private bays?: WashBay[];
  private near = false;
  private facingClerk = false;
  private yaw = 0.115;
  private pitch = -0.13;
  private strafe = 0;
  private forward = 0;
  private keys = new Set<string>();

  constructor(
    door: BusinessDoor,
    night: number,
    source: (index: number) => T.Object3D | undefined,
    private proximity: (near: boolean) => void,
    vehicle: () => T.Object3D | undefined = () => undefined
  ) {
    let seed = 0;
    for (const letter of door.id) seed = (Math.imul(seed, 31) + letter.charCodeAt(0)) >>> 0;
    this.room = new BusinessRoom(seed, () => {
      this.dirty = true;
    });
    if (door.kind === 'car_wash') {
      this.bays = WASH_LANES.map((_, lane) => new WashBay(this.scene, source, seed, vehicle, lane));
      this.worker = this.bays[0].worker;
      this.camera.position.set(1.04, 1.56, 2.8);
      this.yaw = 0.18;
    } else {
      const work =
        door.kind === 'garage'
          ? mechanicWork(this.room)
          : door.kind === 'lodging'
            ? receptionWork(this.room)
            : undefined;
      const shirt =
        door.kind === 'garage' ? (door.trade === 'motorcycle_repair' ? 0x214058 : 0x2c4147) : undefined;
      this.worker = new BusinessAttendant(source, seed, work, shirt);
      this.worker.group.position.set(0, 0, work ? -2.09 : -2.28);
      this.scene.add(this.worker.group);
      this.camera.position.set(0.58, 1.56, 2.8);
    }
    const light = new T.DirectionalLight(0xffecd4, 1.28 - 0.6 * night);
    light.position.set(2, 4, 4);
    const ceiling = new T.HemisphereLight(0xfff4e6, 0xc6b9ac, 1.54);
    const counter = new T.PointLight(0xffdca0, 5.25, 4, 2);
    counter.position.set(-0.45, 2.72, -1.15);
    this.scene.background = new T.Color(0x787473);
    if (this.bays) {
      ceiling.color.setHex(0xe6f9ff);
      ceiling.groundColor.setHex(0x9fb4c2);
      ceiling.intensity = 2.3;
      counter.color.setHex(0xd9fbff);
      counter.position.set(0, 3.25, -2.15);
      counter.intensity = 8;
    } else if (door.kind === 'garage') {
      ceiling.color.setHex(0xf0f6ff);
      counter.color.setHex(0xe0f4ff);
      counter.position.set(0, 2.32, -1.26);
      counter.intensity = 3.4;
    } else if (door.kind === 'lodging') {
      counter.position.set(0, 2.22, -1.12);
      counter.intensity = 3.2;
    }
    this.scene.add(this.room.group, ceiling, light, counter);
    try {
      furnish(this.room, door, night);
      if (!this.bays && door.kind !== 'garage' && door.kind !== 'lodging') {
        const spot = findBrowsingSpace(this.room, seed);
        if (spot) {
          this.customer = new ShopCustomer(source, seed, spot);
          this.scene.add(this.customer.actor.group);
        }
      }
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  greet() {
    this.facingClerk = true;
  }
  look(dx: number, dy: number) {
    this.facingClerk = false;
    this.yaw -= dx * 0.006;
    this.pitch = clamp(this.pitch - dy * 0.005, -1.24, 0.94);
    this.dirty = true;
  }
  key(key: string, down: boolean) {
    if (down) this.keys.add(key);
    else this.keys.delete(key);
  }
  walk(strafe: number, forward: number) {
    this.strafe = strafe;
    this.forward = forward;
  }
  stop() {
    this.keys.clear();
    this.walk(0, 0);
  }
  invalidate() {
    this.dirty = true;
  }
  draw(renderer: T.WebGLRenderer, delta: number, reduced: boolean) {
    if (this.dead) return;
    const dt = clamp(delta, 0, 0.08);
    const held = (key: string) => Number(this.keys.has(key));
    const turn = held('arrowright') - held('arrowleft');
    if (turn) this.look(turn * dt * 305, 0);
    const f = this.forward + held('w') + held('arrowup') - held('s') - held('arrowdown');
    const s = this.strafe + held('d') - held('a');
    const p = this.camera.position;
    if (f || s) {
      this.facingClerk = false;
      const step = (1.68 * dt) / Math.max(1, Math.hypot(f, s));
      const c = Math.cos(this.yaw),
        a = Math.sin(this.yaw);
      const x = p.x + (c * s - a * f) * step,
        z = p.z - (c * f + a * s) * step;
      if (x !== p.x && this.room.clear(x, p.z) && (!this.customer || this.customer.clear(x, p.z))) {
        p.x = x;
        this.dirty = true;
      }
      if (z !== p.z && this.room.clear(p.x, z) && (!this.customer || this.customer.clear(p.x, z))) {
        p.z = z;
        this.dirty = true;
      }
    }
    const across = p.x - this.worker.group.position.x;
    const distance = p.z - this.worker.group.position.z;
    if (this.facingClerk) {
      const angle = Math.atan2(across, distance) - this.yaw;
      const deltaYaw = Math.atan2(Math.sin(angle), Math.cos(angle));
      const weight = reduced ? 1 : 1 - Math.exp(-dt * 12);
      this.yaw += deltaYaw * weight;
      this.pitch += (-0.053 - this.pitch) * weight;
      this.dirty = true;
      if (reduced || Math.abs(deltaYaw) + Math.abs(this.pitch + 0.053) < 0.002) this.facingClerk = false;
    }
    if (this.bays) {
      for (const bay of this.bays) if (bay.update(p, this.yaw, dt, reduced)) this.dirty = true;
    } else {
      // Keep both actors on the same timeline even behind the camera. An
      // offscreen pose alone should not redraw a stationary shop. Moving,
      // looking, resizing and loading finishes still invalidate the view.
      if (this.worker.update(across, distance, dt, reduced) && !this.dirty) {
        this.dirty = this.room.actorInView(this.worker.group.position);
      }
      if (this.customer?.update(p, dt, reduced) && !this.dirty) {
        this.dirty = this.room.actorInView(this.customer.actor.group.position);
      }
    }
    const near =
      this.worker.group.visible &&
      Math.hypot(across, distance) < (this.near ? 3.25 : 2.92) &&
      Math.cos(this.yaw - Math.atan2(across, distance)) > 0.77;
    if (near !== this.near) {
      this.near = near;
      this.proximity(near);
    }
    renderer.getDrawingBufferSize(this.size);
    if (!this.size.x || !this.size.y) return;
    if (!this.size.equals(this.previousSize)) {
      this.previousSize.copy(this.size);
      this.camera.aspect = this.size.x / this.size.y;
      this.camera.fov = this.camera.aspect < 0.8 ? 85 : 61;
      this.camera.updateProjectionMatrix();
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.room.cull(this.camera);
    renderer.render(this.scene, this.camera);
    this.dirty = false;
  }
  dispose() {
    if (this.dead) return;
    this.dead = true;
    if (this.bays) this.bays.forEach((bay) => bay.dispose());
    else this.worker.dispose();
    this.customer?.actor.dispose();
    this.room.dispose();
    this.scene.clear();
  }
}
