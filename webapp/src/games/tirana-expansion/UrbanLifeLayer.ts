import * as THREE from 'three';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import { WORLD } from '../tiranastreets/shared/world.mjs';
import { RIVER_TREES } from '../tiranastreets/shared/landscape.mjs';
import { onCarriageway } from '../tiranastreets/shared/streetLayout.mjs';
import { insideBuildingEnvelope } from '../tiranastreets/shared/streetSafety.mjs';
import {STREET_LIFE} from '../tirana-street-life/registry.mjs';

type Point = { x: number; z: number };
type Site = Point & { yaw: number; shadow: boolean };
type Anchor = Site & { active: boolean };
type FurnitureBatch = { anchors: Anchor[]; meshes: THREE.InstancedMesh[]; rebuild: () => void };

const hash = (value: number) => {
  const n = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return n - Math.floor(n);
};

// Only the first 38 eligible locations are used. Keep the filtered road
// index stable, including short segments, so the existing placements match.
function amenitySites(): Site[] {
  const sites: Site[] = [];
  let index = -1;
  for (const road of WORLD.roads) {
    if (road.walk || road.bridge || !(road.w >= 5.5)) continue;
    index++;
    if (index % 9) continue;
    const dx = road.b[0] - road.a[0], dz = road.b[1] - road.a[1], length = Math.hypot(dx, dz);
    if (length < 34) continue;
    const ux = dx / length, uz = dz / length, side = index % 2 ? -1 : 1;
    const x = road.a[0] + dx * (0.35 + hash(index) * 0.3) + uz * side * (road.w / 2 + 3.3);
    const z = road.a[1] + dz * (0.35 + hash(index) * 0.3) - ux * side * (road.w / 2 + 3.3);
    if (onCarriageway(x, z, 0.8) || insideBuildingEnvelope({x,z}) ||
        sites.some(p => Math.hypot(p.x - x, p.z - z) < 42)) continue;
    const nearby = (p: Point) => Math.abs(p.x - x) < 12 && Math.hypot(p.x - x, p.z - z) < 12;
    if (STREET_LIFE.storefronts.some(nearby) || STREET_LIFE.stops.some(nearby) ||
        STREET_LIFE.advertising.some(nearby)) continue;
    sites.push({ x, z, yaw: Math.atan2(dx, dz), shadow: index % 5 < 2 });
    if (sites.length === 38) break;
  }
  return sites;
}

// Shared only before the course-specific exclusions. Visibility state is
// private to each scene, even when one game loads while another retires.
let catalogue: readonly Site[] | undefined;

/** Batched decorative street furniture for both Tirana games. Each table,
 * chairs, planters and bin stream together. River bins stream independently. */
export class UrbanLifeLayer {
  readonly group = new THREE.Group();
  private batches: FurnitureBatch[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private retired = false;
  private disposed = false;

  constructor(options:StreetDetailOptions={}) {
    const exclude=options.track?ribbonExclusion(options.track):()=>false;
    this.group.name = 'Tirana:batched-urban-life';
    // Include the furthest planter, not just the table centre.
    const sites = (catalogue ??= amenitySites()).filter(site => !exclude(site.x,site.z,4))
      .map(site => ({ ...site, active: true }));
    const riverBins = RIVER_TREES.filter((_,i) => i%11===0).slice(0,55)
      .map(p => ({x:p.x+1.7,z:p.z-1.7})).filter(p => !exclude(p.x,p.z,.35))
      .map((p,i) => ({ ...p, yaw: i, shadow: i%5<2, active: true }));
    if (!sites.length && !riverBins.length) return;

    const metal = this.material(0x263238, 0.48, 0.65), wood = this.material(0x7a4b2d, 0.76), stone = this.material(0x8d9290, 0.9);
    const tableTop = this.geometry(new THREE.CylinderGeometry(0.64, 0.64, 0.07, 20));
    const pole = this.geometry(new THREE.CylinderGeometry(0.045, 0.055, 0.72, 8));
    const chair = this.geometry(new THREE.BoxGeometry(0.58, 0.07, 0.54));
    const bin = this.geometry(new THREE.CylinderGeometry(0.31, 0.27, 0.88, 14));
    const planter = this.geometry(new THREE.CylinderGeometry(0.54, 0.46, 0.55, 14));
    const dummy = new THREE.Object3D();
    const put = (mesh: THREE.InstancedMesh, x: number, y: number, z: number, yaw = 0, sx = 1, sy = 1, sz = 1) => {
      dummy.position.set(x, y, z); dummy.rotation.set(0, yaw, 0); dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix(); mesh.setMatrixAt(mesh.count++, dummy.matrix);
    };

    // Preserve each original shadow assignment without submitting five
    // city-wide copies of every batch or treating index buckets as districts.
    for (const shadow of [true, false]) {
      const tables = sites.filter(p => p.shadow === shadow);
      const extras = riverBins.filter(p => p.shadow === shadow);
      if (!tables.length && !extras.length) continue;
      const meshes: THREE.InstancedMesh[] = [];
      const batch = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
        const mesh = new THREE.InstancedMesh(geometry, material, count);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.castShadow = shadow; mesh.receiveShadow = true;
        meshes.push(mesh); this.group.add(mesh);
        return mesh;
      };
      const tops = batch(tableTop, wood, tables.length), legs = batch(pole, metal, tables.length * 5);
      const seats = batch(chair, wood, tables.length * 4), planters = batch(planter, stone, tables.length * 2);
      const bins = batch(bin, metal, tables.length + extras.length);
      const rebuild = () => {
        for (const mesh of meshes) mesh.count = 0;
        for (const site of tables) {
          if (!site.active) continue;
          const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
          put(tops, site.x, 0.76, site.z); put(legs, site.x, 0.38, site.z);
          for (let chairIndex = 0; chairIndex < 4; chairIndex++) {
            const a = chairIndex * Math.PI / 2, x = site.x + Math.sin(a) * 1.08, z = site.z + Math.cos(a) * 1.08;
            put(seats, x, 0.48, z, a); put(legs, x, 0.24, z, a, 0.8, 0.62, 0.8);
          }
          put(bins, site.x + c * 2.35, 0.45, site.z - s * 2.35);
          for (const side of [-1, 1]) put(planters, site.x + c * 2.9 + s * side * 1.6, 0.28, site.z - s * 2.9 + c * side * 1.6);
        }
        for (const p of extras) if (p.active) put(bins, p.x, .45, p.z, p.yaw);
        for (const mesh of meshes) {
          mesh.visible = mesh.count > 0;
          mesh.boundingBox = null;
          if (!mesh.visible) continue;
          mesh.computeBoundingSphere();
          mesh.instanceMatrix.clearUpdateRanges();
          mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
          mesh.instanceMatrix.needsUpdate = true;
        }
      };
      this.batches.push({anchors: [...tables, ...extras], meshes, rebuild});
      rebuild();
    }
  }

  private geometry<T extends THREE.BufferGeometry>(geometry: T) { this.geometries.push(geometry); return geometry; }
  private material(color: number, roughness: number, metalness = 0) {
    const material = new THREE.MeshStandardMaterial({ color, roughness, metalness }); this.materials.push(material); return material;
  }
  update(_seconds: number, viewer?: Point, battery = false) {
    if (this.retired) return;
    const radius = battery ? 260 : 520;
    for (const batch of this.batches) {
      let changed = false;
      for (const p of batch.anchors) {
        const active = !viewer || (p.x - viewer.x) ** 2 + (p.z - viewer.z) ** 2 < radius * radius;
        if (active !== p.active) { p.active = active; changed = true; }
      }
      if (changed) batch.rebuild();
    }
  }
  retire() { this.retired = true; this.group.visible = false; }
  dispose() {
    if (this.disposed) return;
    this.disposed = true; this.retire();
    this.group.removeFromParent(); this.group.clear();
    for (const batch of this.batches) for (const mesh of batch.meshes) mesh.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.batches.length = this.geometries.length = this.materials.length = 0;
  }
}
