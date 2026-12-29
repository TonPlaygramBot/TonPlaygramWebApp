import * as T from 'three';
import type { AccessSite } from '../shared/buildingAccess.mjs';

// Original game props for the public rooms in playableFoyers.mjs. Never infer
// a tenant, interior layout or opening hours from a building's name.
type Trade = 'cafe' | 'counter' | 'gallery' | 'atelier' | 'culture';
const uses = new Map<string, Trade>([
  ['486127507', 'cafe'],
  ['555982514', 'cafe'],
  ['336992773', 'counter'],
  ['475524245', 'counter'],
  ['478297117', 'counter'],
  ['696985919', 'counter'],
  ['725681028', 'counter'],
  ['836446502', 'counter'],
  ['331538013', 'gallery'],
  ['638738998', 'gallery'],
  ['332164769', 'atelier'],
  ['320979761', 'culture']
]);

// BuildingAccessVisuals.buildSite supplies the room, doors, stairs and a
// 1.6 × 2.2 table with its top 0.55 m above interiorY. Keep the aisle empty.
function intactSide(site: AccessSite) {
  for (const sign of [1, -1]) {
    const x = site.center.x + sign * site.half;
    if (
      site.lobby.some(([ax, az], i) => {
        const [bx, bz] = site.lobby[(i + 1) % site.lobby.length];
        return (
          ax === x &&
          bx === x &&
          Math.min(az, bz) <= site.center.z - 1.5 &&
          Math.max(az, bz) >= site.center.z + 1.5 &&
          Math.hypot(x - site.entrance.x, (az + bz) / 2 - site.entrance.z) >= 2.1
        );
      })
    )
      return sign;
  }
  return 0;
}

const steel = 0xa5a7a2,
  ink = 0x272c2c,
  cream = 0xefe6ce,
  brass = 0xc69958;
const palette = [0x335354, 0xaa5743, 0xca984c, 0x527890, 0x726556];

// One reusable pair for the entire map. The fittings are static, all colours
// are per instance and both shapes share the same lighting program.
function createBatches() {
  const material = new T.MeshStandardMaterial({ roughness: 0.56, metalness: 0.14 });
  const boxes = new T.InstancedMesh(new T.BoxGeometry(), material, 80);
  const rounds = new T.InstancedMesh(new T.CylinderGeometry(0.5, 0.5, 1, 12), material, 64);
  const colour = new T.Color(),
    part = new T.Object3D(),
    frame = new T.Object3D();
  const put =
    (batch: T.InstancedMesh) =>
    (c: number, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0) => {
      part.position.set(x, y, z);
      part.scale.set(w, h, d);
      part.rotation.z = roll;
      part.updateMatrix();
      batch.setMatrixAt(batch.count, part.matrix.premultiply(frame.matrix));
      batch.setColorAt(batch.count++, colour.setHex(c));
    };
  const box = put(boxes),
    drum = put(rounds);
  const fit = (site: AccessSite) => {
    boxes.count = rounds.count = 0;
    const trade = uses.get(site.buildingId)!;
    const seed = Number(site.buildingId) % palette.length;
    const accent = palette[seed];
    // The atelier's guided arrival crosses the near corner of its table.
    frame.position.set(site.half - 1.15, 0.55, trade === 'atelier' ? -0.38 : 0);
    frame.rotation.y = 0;
    frame.updateMatrix();

    if (trade === 'cafe') {
      // Espresso machine, drip grate, twin group heads, cups and grinder.
      box(ink, -0.14, 0.026, -0.1, 0.78, 0.052, 0.52);
      box(accent, -0.14, 0.201, -0.245, 0.78, 0.298, 0.23);
      box(steel, -0.14, 0.353, -0.1, 0.81, 0.156, 0.5);
      box(ink, -0.14, 0.435, -0.1, 0.75, 0.008, 0.452);
      box(brass, -0.14, 0.32, 0.154, 0.81, 0.026, 0.008);
      for (let i = 0; i < 9; i++) box(steel, -0.46 + i * 0.08, 0.057, 0.015, 0.048, 0.01, 0.234);
      for (const x of [-0.33, 0.04]) {
        drum(ink, x, 0.257, 0.03, 0.092, 0.036, 0.092);
        box(ink, x + 0.082, 0.246, 0.09, 0.158, 0.017, 0.029);
        for (const dx of [-0.055, 0, 0.055])
          box(dx === 0 ? 0x619c84 : ink, x + dx, 0.383, 0.155, 0.036, 0.024, 0.01);
        drum(cream, x, 0.107, 0.03, 0.091, 0.09, 0.091);
        drum(0x602d17, x, 0.153, 0.03, 0.076, 0.004, 0.076);
        box(cream, x + 0.051, 0.111, 0.03, 0.03, 0.036, 0.015);
        for (let i = 0; i < 2; i++) drum(cream, x + i * 0.102, 0.484, 0.014, 0.089, 0.09, 0.089);
      }
      drum(ink, 0.424, 0.119, -0.152, 0.228, 0.238, 0.228);
      drum(steel, 0.424, 0.266, -0.152, 0.174, 0.056, 0.174);
      drum(0x563727, 0.424, 0.377, -0.152, 0.202, 0.166, 0.202);
      drum(ink, 0.424, 0.473, -0.152, 0.224, 0.026, 0.224);
      for (let i = 0; i < 4; i++) drum(cream, 0.47, 0.01 + i * 0.012, 0.11, 0.153, 0.016, 0.153);
    } else if (trade === 'counter') {
      // Till, receipt, facing screen, card reader and wrapped stock.
      box(ink, -0.24, 0.057, 0, 0.48, 0.114, 0.41);
      box(steel, -0.24, 0.057, 0.21, 0.412, 0.073, 0.01);
      box(ink, -0.24, 0.067, 0.224, 0.078, 0.016, 0.02);
      drum(ink, -0.24, 0.199, -0.074, 0.063, 0.17, 0.063);
      box(ink, -0.24, 0.345, -0.074, 0.431, 0.257, 0.043);
      box(0x497476, -0.24, 0.345, -0.051, 0.396, 0.22, 0.005);
      for (let i = 0; i < 4; i++) box(cream, -0.318, 0.41 - 0.036 * i, -0.047, 0.155, 0.009, 0.003);
      box(0x9cecbd, -0.112, 0.285, -0.047, 0.084, 0.019, 0.003);
      box(cream, -0.088, 0.164, 0.08, 0.081, 0.1, 0.009);
      box(ink, 0.15, 0.043, 0.193, 0.145, 0.086, 0.227);
      box(0x95c1a3, 0.15, 0.088, 0.145, 0.108, 0.005, 0.078);
      for (let i = 0; i < 9; i++)
        box(
          i === 8 ? accent : steel,
          0.117 + (i % 3) * 0.033,
          0.091,
          0.205 + Math.floor(i / 3) * 0.031,
          0.023,
          0.01,
          0.021
        );
      for (let i = 0; i < 3; i++) {
        const x = 0.12 + i * 0.179,
          h = 0.209 + i * 0.034;
        box(palette[(seed + i) % 5], x, h / 2, -0.213, 0.164, h, 0.207);
        box(cream, x, h * 0.6, -0.108, 0.139, 0.061, 0.004);
      }
    } else {
      // Mounted artwork and catalogues. The studio also has a brush pot.
      box(ink, -0.22, 0.019, -0.119, 0.688, 0.038, 0.31);
      box(brass, -0.22, 0.341, -0.119, 0.54, 0.606, 0.046);
      box(cream, -0.22, 0.341, -0.094, 0.5, 0.566, 0.006);
      box(accent, -0.22, 0.341, -0.087, 0.382, 0.436, 0.008);
      box(0xe8b865, -0.25, 0.32, -0.081, 0.19, 0.26, 0.005, -0.43);
      box(ink, -0.164, 0.35, -0.077, 0.112, 0.238, 0.004, 0.35);
      for (let i = 0; i < 4; i++) {
        box(palette[(seed + i) % 5], 0.346, 0.021 + 0.042 * i, 0.128, 0.299, 0.042, 0.256);
        box(cream, 0.346, 0.021 + 0.042 * i, 0.256, 0.27, 0.031, 0.004);
      }
      if (trade === 'atelier') {
        drum(0x996948, 0.34, 0.079, -0.187, 0.14, 0.158, 0.14);
        for (let i = 0; i < 5; i++) {
          const x = 0.29 + 0.025 * i,
            h = 0.13 + 0.016 * (i % 3);
          drum(brass, x, 0.158 + h / 2, -0.182, 0.011, h, 0.011);
          drum(palette[i], x, 0.18 + h, -0.182, 0.018, 0.044, 0.018);
        }
      } else {
        drum(ink, 0.346, 0.027, -0.229, 0.24, 0.054, 0.24);
        box(brass, 0.346, 0.251, -0.229, 0.062, 0.42, 0.1, 0.28);
        box(accent, 0.37, 0.28, -0.227, 0.058, 0.295, 0.088, -0.72);
      }
    }

    const side = intactSide(site);
    if (side) {
      // Draw an inward-facing relief only against a real wall segment.
      // The skirting, door, access line and stair landings stay clear.
      frame.position.set(side * site.half, 2.16, 0);
      frame.rotation.y = (-side * Math.PI) / 2;
      frame.updateMatrix();
      box(ink, 0, 0.34, 0.071, 2.36, 0.68, 0.052);
      box(brass, 0, 0.04, 0.103, 2.34, 0.052, 0.016);
      if (trade === 'gallery' || trade === 'culture' || trade === 'atelier') {
        for (let i = 0; i < 3; i++) {
          const x = (i - 1) * 0.746;
          box(cream, x, 0.355, 0.113, 0.666, 0.514, 0.032);
          box(palette[(seed + i) % 5], x, 0.355, 0.138, 0.546, 0.416, 0.018);
          box(brass, x, 0.355, 0.157, 0.24, 0.23, 0.02, (i + 1) * 0.49);
        }
      } else {
        for (let i = 0; i < 2; i++) {
          const y = 0.084 + i * 0.28;
          box(0x8c6542, 0, y, 0.144, 2.26, 0.04, 0.168);
          for (let j = 0; j < 10; j++) {
            const x = (j - 4.5) * 0.214,
              h = 0.142 + 0.021 * ((j + seed + i) % 4);
            const c = palette[(seed + i + j) % 5];
            if (trade === 'cafe') {
              drum(c, x, y + 0.02 + h / 2, 0.163, 0.12, h, 0.12);
              drum(brass, x, y + 0.024 + h, 0.163, 0.126, 0.009, 0.126);
            } else {
              box(c, x, y + 0.02 + h / 2, 0.163, 0.178, h, 0.114);
              box(cream, x, y + 0.02 + h * 0.65, 0.221, 0.11, 0.043, 0.003);
            }
          }
        }
      }
    }
    for (const mesh of [boxes, rounds]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  };
  const dispose = () => {
    for (const mesh of [boxes, rounds]) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    material.dispose();
  };
  return { boxes, rounds, fit, dispose };
}

type Viewer = { x: number; z: number };
function within(site: AccessSite, viewer: Viewer, y: number, r: number) {
  return (
    Math.abs(y - site.interiorY) < 3 && (site.center.x - viewer.x) ** 2 + (site.center.z - viewer.z) ** 2 < r * r
  );
}

export class PublicFoyerFittings {
  private readonly rooms: AccessSite[];
  private readonly group = new T.Group();
  private batches?: ReturnType<typeof createBatches>;
  private current?: AccessSite;
  constructor(scene: T.Scene, sites: readonly AccessSite[]) {
    this.rooms = sites.filter((s) => s.kind === 'public-foyer' && uses.has(s.buildingId));
    this.group.name = 'Tirana · public foyer fittings';
    this.group.visible = false;
    scene.add(this.group);
  }

  update(viewer: Viewer | undefined, y: number, battery: boolean) {
    const range = battery ? 15 : 25;
    if (!viewer) {
      this.group.visible = false;
      return;
    }
    if (this.current && within(this.current, viewer, y, range + 3)) {
      this.group.visible = true;
      return;
    }
    let next: AccessSite | undefined;
    for (const site of this.rooms)
      if (within(site, viewer, y, range)) {
        next = site;
        break;
      }
    this.group.visible = !!next;
    if (!next) return;
    if (!this.batches) {
      this.batches = createBatches();
      this.group.add(this.batches.boxes, this.batches.rounds);
    }
    this.current = next;
    this.group.position.set(next.center.x, next.interiorY, next.center.z);
    this.batches.fit(next);
  }

  dispose() {
    this.group.removeFromParent();
    this.batches?.dispose();
    this.batches = undefined;
    this.current = undefined;
    this.group.clear();
  }
}
