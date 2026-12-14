import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SquareFlags } from './SquareFlags';
import { GARDENS, SQUARE_FLAGS } from './squareGarden.mjs';

type Exclusion = (x: number, z: number, radius: number) => boolean;
type Garden = typeof GARDENS[number];
type Instance = [number, number, number, number, number, number];

/** A small, tileable vein pattern shared by the stone slabs. */
function marble() {
  const width = 128, height = 64;
  const data = new Uint8Array(width * height * 4);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const x = Math.PI * 2 * i / width, y = Math.PI * 2 * j / height;
    const fold = 3 * x - y + Math.sin(2 * x + y) + .25 * Math.sin(4 * y + 2 * x);
    const vein = Math.abs(Math.sin(fold + .14 * Math.cos(8 * x + y)));
    const value = 225 + 9 * Math.sin(fold) - 39 * Math.exp(-vein * 18) + 5 * Math.sin(43 * x - 23 * y);
    data.set([value + 3, value, value - 5, 255], (j * width + i) * 4);
  }
  const t = new T.DataTexture(data, width, height);
  t.colorSpace = T.SRGBColorSpace;
  t.generateMipmaps = true;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

function seatGeometry(wood: boolean, backrest: boolean) {
  const parts: T.BufferGeometry[] = [];
  function part(geometry: T.BufferGeometry, x: number, y: number, z: number, color: number) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (geometry !== g) geometry.dispose();
    const count = g.attributes.position.count, colors = new Float32Array(count * 3);
    const c = new T.Color(color);
    for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g.translate(x, y, z));
  }
  for (const s of [-1, 1]) {
    part(new T.BoxGeometry(.24, .4, .49), s * .78, .19, 0, 0xb7b4ae);
    if (backrest) part(new T.BoxGeometry(.055, .57, .052).rotateX(-.12), s * .78, .65, -.258, 0x444542);
  }
  part(new T.BoxGeometry(1.89, .072, .45), 0, .385, 0, 0x6f6c65);
  if (!wood) {
    part(new RoundedBoxGeometry(2.28, .166, .606, 1, .027), 0, .472, 0, 0xfffdfb);
  } else {
    for (let i = 0; i < 5; i++) {
      part(new T.BoxGeometry(2.11, .067, .1), 0, .45, (i - 2) * .114, i % 2 ? 0xb0784c : 0x956349);
    }
    if (backrest) for (let i = 0; i < 3; i++) {
      part(new T.BoxGeometry(2.11, .104, .058).rotateX(-.12), 0, .65 + i * .126, -.203 - i * .015, 0xa87553);
    }
  }
  const merged = mergeGeometries(parts)!;
  for (const g of parts) g.dispose();
  return merged;
}

/** Three tufts per run. Foliage and small flower tips share one two-sided mesh. */
function borderGeometry() {
  const positions: number[] = [], colors: number[] = [];
  const tip = new T.Color(0x9ead62), leaf = new T.Color(0x375731);
  const flower = new T.Color(0xe4ba80);
  for (let j = 0; j < 3; j++) {
    const x = (j - 1) * .59, z = j % 2 ? .146 : -.113;
    for (let i = 0; i < 7; i++) {
      const a = 2.4 * i + j, dx = Math.cos(a), dz = Math.sin(a);
      const h = .19 + (i % 3) * .074 + j * .026;
      positions.push(x + .09 * dx, 0, z + .09 * dz,
        x + .29 * dx, h, z + .29 * dz,
        x - .12 * dz, .035, z + .12 * dx);
      colors.push(...leaf.toArray(), ...tip.toArray(), ...leaf.toArray());
    }
    const h = .33 + .04 * j;
    positions.push(x - .025, .1, z, x, h, z, x + .025, .1, z,
      x, h - .06, z, x - .078, h, z + .03, x + .071, h + .02, z - .04);
    colors.push(...leaf.toArray(), ...tip.toArray(), ...leaf.toArray(),
      ...flower.toArray(), 1, .86, .68, 1, .79, .48);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** Static batches, built on first approach. No draw calls outside the two gardens. */
export class SquareGardenLayer {
  readonly group = new T.Group();
  private readonly zones = new Map<Garden, T.Group>();
  private readonly blocked?: Exclusion;
  private dead = false;
  private flags?: SquareFlags;
  private flagsChecked = false;
  private vein?: T.DataTexture;
  private stone?: T.MeshStandardMaterial;
  private trim?: T.MeshStandardMaterial;
  private foliage?: T.MeshStandardMaterial;

  constructor(blocked?: Exclusion) {
    this.blocked = blocked;
    this.group.name = 'Tirana:Skenderbej-and-Opera-gardens';
  }

  private build(garden: Garden) {
    const zone = new T.Group();
    zone.name = 'Tirana:garden:' + garden.name;
    this.zones.set(garden, zone);
    this.group.add(zone);
    const batch = (name: string, rows: Instance[], geometry: T.BufferGeometry, material: T.Material) => {
      if (!rows.length) { geometry.dispose(); return; }
      const mesh = new T.InstancedMesh(geometry, material, rows.length);
      const pose = new T.Object3D();
      mesh.name = zone.name + ':' + name;
      mesh.receiveShadow = true;
      rows.forEach(([x, y, z, angle, length, height], i) => {
        pose.position.set(x, y, z);
        pose.rotation.y = -angle;
        pose.scale.set(length, height, 1);
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
      });
      mesh.computeBoundingSphere();
      zone.add(mesh);
    };
    const opera = garden.name === 'Opera';
    const seats: Instance[][] = [[], []], edges: Instance[] = [], plants: Instance[] = [];
    for (const [, x, z, angle, back] of garden.seats) {
      if (!this.blocked?.(x, z, 1.32)) seats[back].push([x, 0, z, angle, 1, 1]);
    }
    for (const [way, x0, z0, dx, dz, sign, count] of garden.strips) {
      const length = Math.hypot(dx, dz), angle = Math.atan2(dz, dx);
      for (let i = 0; i < count; i++) {
        const x = x0 + i * dx, z = z0 + i * dz;
        if (this.blocked?.(x, z, length / 2 + 1)) continue;
        edges.push([x, .105, z, angle, length - .018, 1]);
        plants.push([x - sign * .55 * dz / length, opera ? .061 : .112, z + sign * .55 * dx / length,
          angle + (i % 2) * Math.PI, length / 1.9, .74 + ((way + i * 7) % 17) * .03]);
      }
    }
    for (let i = 0; i < seats.length; i++) if (seats[i].length) {
      this.vein ??= marble();
      this.stone ??= new T.MeshStandardMaterial({ map: this.vein, roughness: .64, vertexColors: true });
      batch(i ? 'backed-seats' : 'seats', seats[i], seatGeometry(opera, !!i), this.stone);
    }
    if (edges.length) {
      this.trim ??= new T.MeshStandardMaterial({ color: 0xb1a793, roughness: .89 });
      this.foliage ??= new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .93 });
      batch('path-edging', edges, new T.BoxGeometry(1, .176, .194), this.trim);
      batch('perennials', plants, borderGeometry(), this.foliage);
    }
    return zone;
  }

  update(viewer?: {x: number; z: number}, battery = false) {
    if (this.dead || !viewer) return;
    for (const garden of GARDENS) {
      const [x, z] = garden.center;
      const radius = garden.name === 'Opera' ? 109 : 55;
      const near = Math.hypot(viewer.x - x, viewer.z - z) < radius + (battery ? 67 : 140);
      const zone = this.zones.get(garden) ?? (near ? this.build(garden) : undefined);
      if (zone) zone.visible = near;
    }
    // Taller than the garden furniture, the two masts remain visible across the square.
    const near = Math.hypot(viewer.x, viewer.z + 105) < (battery ? 315 : 490);
    if (near && !this.flagsChecked) {
      this.flagsChecked = true;
      const sites = SQUARE_FLAGS.filter(({x,z}) => !this.blocked?.(x, z, .34));
      if (sites.length) {
        this.flags = new SquareFlags(sites);
        this.group.add(this.flags.group);
      }
    }
    if (this.flags) this.flags.group.visible = near;
  }

  retire() { this.dead = true; this.group.visible = false; this.flags?.retire(); }

  dispose() {
    this.retire();
    this.flags?.dispose();
    this.flags = undefined;
    this.group.traverse(obj => {
      if (obj instanceof T.InstancedMesh) { obj.geometry.dispose(); obj.dispose(); }
    });
    this.group.clear();
    this.group.removeFromParent();
    this.zones.clear();
    this.stone?.dispose(); this.trim?.dispose(); this.foliage?.dispose(); this.vein?.dispose();
    this.stone = this.trim = this.foliage = this.vein = undefined;
  }
}
