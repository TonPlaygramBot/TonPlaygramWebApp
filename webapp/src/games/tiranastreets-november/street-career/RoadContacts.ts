import {
  BufferAttribute, BufferGeometry, DataTexture, DynamicDrawUsage, LinearFilter,
  Mesh, MeshBasicMaterial, Sphere, Vector3, type Frustum, type Group,
} from 'three';
import { cityAltitude } from '../../tirana-east/cityTerrain.mjs';
import { groundHeight } from '../../tirana-east/terrainCore.mjs';
import { ROAD_LEVEL } from '../../tirana-neighbourhood/sidewalkLevels';
import { insideRing } from '../../tirana-environment/surfaceCore.mjs';
import { roadRing, staticRoadBends } from '../../tirana-environment/roadSurfaceCore.mjs';
import { roadsNear } from '../../tiranastreets/shared/streetLayout.mjs';
import { WORLD } from '../../tiranastreets/shared/world.mjs';
import type { RollingWheel } from '../rollingWheels';

type Vehicle = { group: Group; wheels: RollingWheel[] };
const capacity = 8;
const patches = capacity * 5;

function contactMap() {
  const data = new Uint8Array(32 * 32 * 4);
  for (let y = 0; y < 32; ++y) for (let x = 0; x < 32; ++x) {
    const d = ((x - 15.5) ** 2 + (y - 15.5) ** 2) / 225;
    const i = (y * 32 + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 255;
    data[i + 3] = Math.round(255 * Math.max(0, 1 - d) ** 2);
  }
  const map = new DataTexture(data, 32, 32);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Local ambient occlusion only. One small batch on the street, independent
// of sun direction. Sample the live hubs after suspension and steering.
// CityRelief raises these vertices in the same pass as the asphalt.
export class RoadContacts {
  private readonly positions = new BufferAttribute(new Float32Array(patches * 12), 3).setUsage(DynamicDrawUsage);
  private readonly colors = new BufferAttribute(new Uint8Array(patches * 16).fill(255), 4, true).setUsage(DynamicDrawUsage);
  private readonly bounds = new Sphere(new Vector3(), 4);
  private readonly hub = new Vector3();
  private readonly nearest: Vehicle[] = [];
  private readonly distances = new Float32Array(capacity);
  private count = 0;
  private readonly support = new WeakMap<Group,{x:number; z:number; ring:number[][]|null}>();
  private readonly point = [0,0];
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;

  constructor() {
    const g = new BufferGeometry(), uv = new Float32Array(patches * 8), index = [];
    for (let i = 0; i < patches; ++i) {
      uv.set([0,0, 1,0, 1,1, 0,1], i * 8);
      const j = i * 4;
      index.push(j, j + 1, j + 2, j, j + 2, j + 3);
    }
    g.setIndex(index).setAttribute('uv', new BufferAttribute(uv, 2));
    g.setAttribute('position', this.positions).setAttribute('color', this.colors);
    this.mesh = new Mesh(g, new MeshBasicMaterial({
      color: 0x0b1018, transparent: true, vertexColors: true, map: contactMap(),
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, toneMapped: false
    }));
    this.mesh.name = 'Career road tyre contacts';
    this.mesh.visible = this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    this.mesh.raycast = () => {};
  }

  // Same polygons as UrbanRoadCells. Query the existing 32 m road index
  // only on a segment change. Never raise the player's anchored seat,
  // transfer or cockpit. Taper to the original height outside close range.
  roadHeight(group: Group, x: number, z: number, distance: number, traffic: boolean) {
    if (distance >= 46) return;
    let last = this.support.get(group);
    if (!last) {
      last = {x: NaN, z: NaN, ring: null};
      this.support.set(group, last);
    }
    if (last.x !== x || last.z !== z) {
      last.x = this.point[0] = x;
      last.z = this.point[1] = z;
      if (!last.ring || !insideRing(this.point, last.ring)) {
        last.ring = null;
        for (const road of roadsNear(x,z)) {
          if (road.walk || road.tunnel || road.bridge) continue;
          const ring = roadRing(road,road.w,.06,staticRoadBends(WORLD.roads));
          if (ring && insideRing(this.point,ring)) {
            last.ring = ring;
            break;
          }
        }
      }
    }
    if (!last.ring) return;
    const blend = traffic ? Math.min(1,(46-distance)/12) : 0;
    return .03 + (ROAD_LEVEL - .01 - .03) * blend;
  }

  consider(car: Vehicle, eye: Vector3, frustum: Frustum) {
    if (!car.group.visible || car.wheels.length !== 4) return;
    const p = car.group.position;
    const d = eye.distanceToSquared(p);
    if (d >= 34 ** 2 || (this.nearest.length === capacity && d >= this.distances[capacity - 1])) return;
    this.bounds.center.copy(p);
    this.bounds.center.y += cityAltitude(p.x, p.z);
    if (!frustum.intersectsSphere(this.bounds)) return;
    let i = Math.min(capacity - 1, this.nearest.length);
    while (i && d < this.distances[i - 1]) {
      this.nearest[i] = this.nearest[i - 1];
      this.distances[i] = this.distances[i - 1];
      --i;
    }
    this.nearest[i] = car;
    this.distances[i] = d;
  }

  private patch(x: number, z: number, dx: number, dz: number, halfWidth: number, halfLength: number, alpha: number) {
    const i = this.count++ * 4;
    for (let j = 0; j < 4; ++j) {
      const across = j === 0 || j === 3 ? -halfWidth : halfWidth;
      const along = j < 2 ? -halfLength : halfLength;
      const px = x - dz * across + dx * along, pz = z + dx * across + dz * along;
      this.positions.setXYZ(i + j, px, groundHeight(px, pz) + ROAD_LEVEL + .004, pz);
      this.colors.setW(i + j, alpha);
    }
  }

  flush(sunShadows: boolean) {
    this.count = 0;
    for (let i = 0; i < this.nearest.length; i++) {
      const {group, wheels} = this.nearest[i];
      // The authored road-car wrapper faces +Z. Contact stays on the road
      // even as the chassis tilts, and fades out once the tyre lifts.
      const dir = this.hub.set(0,0,1).applyQuaternion(group.quaternion);
      const norm = Math.hypot(dir.x, dir.z);
      if (norm < .9) continue;
      const dx = dir.x / norm, dz = dir.z / norm;
      const range = Math.min(1, (34 - Math.sqrt(this.distances[i])) / 14);
      let x = 0, z = 0, weight = 0;
      for (const wheel of wheels) {
        const p = wheel.pivot.getWorldPosition(this.hub);
        const gap = p.y - wheel.radius - groundHeight(p.x, p.z);
        const touch = Math.min(1, (0.29 - gap) / .22);
        if (touch > 0) this.patch(p.x, p.z, dx, dz, .32, .48, touch * range * (sunShadows ? .41 : .52));
        x += p.x; z += p.z;
        weight += Math.max(0, touch);
      }
      if (weight > 0) this.patch(x / 4, z / 4, dx, dz, 1.45, 2.8, weight / 4 * range * (sunShadows ? .23 : .4));
    }
    this.nearest.length = 0;
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.setDrawRange(0, this.count * 6);
    if (!this.count) return;
    for (const attr of [this.positions, this.colors]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.count * 4 * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
}
