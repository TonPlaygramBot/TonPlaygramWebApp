import type { Object3D, Vector3 } from 'three';
import { BusinessAttendant } from './BusinessAttendant';
import type { BusinessRoom } from './BusinessRoom';

// A single visitor per open shop. Check the existing collision layout after
// furnishing and keep both the door and the centre aisle free for the player.
export function findBrowsingSpace(room: BusinessRoom, seed: number) {
  const side = seed & 2 ? -1 : 1;
  for (const dir of [side, -side]) {
    for (const z of [0.26, 1.38, 0.83, 1.95]) {
      for (const x of [1.58 * dir, 1.24 * dir]) {
        if ([-.23,.23,0].every(dx => [-.18,.18,0].every(dz => room.clear(x+dx,z+dz)))) {
          return {x,z,yaw:dir*1.93};
        }
      }
    }
  }
}

export class ShopCustomer {
  readonly actor: BusinessAttendant;
  private readonly cos: number;
  private readonly sin: number;
  constructor(
    source: (index: number) => Object3D | undefined,
    seed: number,
    space: {x:number;z:number;yaw:number}
  ) {
    // Select the other shared citizen, never a copy of the same clerk.
    this.actor = new BusinessAttendant(source, seed ^ 1, undefined, undefined, 'shopper');
    this.actor.group.name = 'Browsing customer';
    this.actor.group.position.set(space.x,0,space.z);
    this.actor.group.rotation.y = space.yaw;
    this.cos = Math.cos(space.yaw);
    this.sin = Math.sin(space.yaw);
  }
  clear(x: number,z: number) {
    const {group}=this.actor;
    return !group.visible || (x-group.position.x)**2+(z-group.position.z)**2>.52**2;
  }
  update(camera: Vector3,dt: number,reduced: boolean) {
    const {group}=this.actor;
    const dx=camera.x-group.position.x, dz=camera.z-group.position.z;
    // A late asset must not appear on top of a visitor already in this spot.
    if (!group.visible && dx*dx+dz*dz<.85**2) return false;
    return this.actor.update(this.cos*dx-this.sin*dz,this.sin*dx+this.cos*dz,dt,reduced);
  }
}
