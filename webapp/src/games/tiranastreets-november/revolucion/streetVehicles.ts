import * as T from 'three';
import { buildCoachwork, type StreetVehicleKind } from './streetCoachwork';

// Festival rosettes are entirely cosmetic, projected onto the saloon's
// fixed hood, boot lid and rear door panels. Keep the moving doors clear.
function festivalLivery() {
  const vertices: number[] = [], colours: number[] = [];
  const rgb = new T.Color();
  for (const [layer, colour] of [0xa76bff, 0x35eed9, 0xff4f93].entries()) {
    rgb.setHex(colour);
    const offset = [-1, 1, 0][layer];
    for (let face = 0; face < 4; face++) {
      function vertex(u: number, v: number) {
        if (face < 2) {
          const x = offset * .458 + u * .194;
          const z = (face === 0 ? -1.926 : 2.03) + v * (face === 0 ? .282 : .187);
          const t = (Math.abs(z) - (face === 0 ? 1.276 : 1.68)) / (face === 0 ? 1.114 : .71);
          vertices.push(x, .992 - .022 * t, z);
        } else {
          vertices.push(face === 2 ? .934 : -.934, .708 + v * .123, .532 + offset * .289 + u * .119);
        }
        colours.push(rgb.r, rgb.g, rgb.b);
      }
      for (let j = 0; j < 6; j++) {
        const a = j * 2.401 + layer;
        const cx = j ? Math.sin(a) * 1.088 : 0, cy = j ? Math.cos(a) * 1.088 : 0;
        const n = j ? 7 : 40;
        function edge(i: number) {
          const angle = 2 * Math.PI * i / n;
          const r = j ? .075 : .73 + .34 * Math.cos(8 * angle + layer) ** 6 + .088 * Math.sin(3 * angle);
          vertex(cx + r * Math.sin(angle), cy + r * Math.cos(angle));
        }
        for (let i = 0; i < n; i++) { vertex(cx, cy); edge(i); edge(i + 1); }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  return g;
}

function parts(kind: StreetVehicleKind) {
  const shape = buildCoachwork(kind);
  const finish = new T.MeshStandardMaterial({
    vertexColors: true, side: T.DoubleSide, roughness: .38, metalness: .29
  });
  const lamps = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: T.DoubleSide });
  return { shape, finish, lamps, users: 0 };
}

const cache = new Map<StreetVehicleKind, ReturnType<typeof parts>>();

/** Geometry and fixed finishes are shared while any car of the same type
 * is visible. Each car owns its moving parts, taillights and festival state.
 * Vehicle origin is on the street. Forward is local -Z. */
export function createStreetVehicle(kind: StreetVehicleKind) {
  let kit = cache.get(kind);
  if (!kit) { kit = parts(kind); cache.set(kind, kit); }
  kit.users++;
  const { shape, finish, lamps } = kit;
  const group = new T.Group();
  group.name = kind === 'ambulance' ? 'Tirana · Ambulancë' : kind === 'van' ? 'Tirana · graphite passenger van' : 'Tirana · long silver saloon';
  function mount(name: string, g: T.BufferGeometry, m: T.Material) {
    const mesh = new T.Mesh(g, m);
    mesh.name = name;
    mesh.receiveShadow = m === finish;
    group.add(mesh);
    return mesh;
  }
  const shell = mount('Coachwork', shape.body, finish);
  shell.castShadow = true;
  mount('Headlights', shape.head, lamps);
  const tail = lamps.clone();
  mount('Brake lamps', shape.brake, tail);
  const doors = shape.doors.map((geo, i) => {
    const door = mount(i ? 'Passenger door' : 'Driver door', geo, finish);
    door.position.set(i ? .905 : -.905, 0, shape.pivot);
    door.castShadow = true;
    return door;
  });
  const wheels = new T.InstancedMesh(shape.wheel, finish, 4);
  wheels.name = 'Alloy wheels';
  wheels.instanceMatrix.setUsage(T.DynamicDrawUsage);
  wheels.receiveShadow = true;
  // Positions stay fixed. Tyres rotate around their local X axis.
  wheels.boundingSphere = new T.Sphere(new T.Vector3(0, shape.r, 0), 2.2);
  group.add(wheels);
  const axle = new T.Object3D();
  let stamp: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial> | undefined;
  let rotation = NaN, open = NaN, paint = NaN, braking: boolean | undefined, dead = false;
  function update(distance: number, brake: boolean, door: number, colour: number, calm: boolean) {
    if (dead) return;
    const roll = calm ? 0 : -distance / shape.r;
    if (roll !== rotation) {
      rotation = roll;
      for (let i = 0; i < 4; i++) {
        axle.position.set(i % 2 ? .822 : -.822, shape.r, i < 2 ? shape.front : shape.rear);
        axle.rotation.set(roll, i % 2 ? 0 : Math.PI, 0, 'XYZ');
        axle.updateMatrix();
        wheels.setMatrixAt(i, axle.matrix);
      }
      wheels.instanceMatrix.needsUpdate = true;
    }
    const swing = T.MathUtils.smoothstep(door, 0, 1) * 1.104;
    if (swing !== open) {
      open = swing;
      doors[0].rotation.y = -swing;
      doors[1].rotation.y = swing;
    }
    if (brake !== braking) {
      braking = brake;
      tail.color.setHex(brake ? 0xff3426 : 0x92121a);
    }
    const level = kind === 'lancia' ? T.MathUtils.clamp(Math.floor(colour), 0, 3) : 0;
    if (paint !== level) {
      paint = level;
      if (level && !stamp) {
        stamp = new T.Mesh(festivalLivery(), lamps);
        stamp.name = 'Festival · livery';
        group.add(stamp);
      }
      if (stamp) {
        stamp.visible = level > 0;
        stamp.geometry.setDrawRange(0, stamp.geometry.attributes.position.count * level / 3);
      }
    }
  }
  update(0, false, 0, 0, true);
  return {
    group, update, dispose() {
      if (dead) return;
      dead = true;
      group.removeFromParent();
      group.clear();
      wheels.dispose(); tail.dispose(); stamp?.geometry.dispose();
      if (--kit.users === 0) {
        cache.delete(kind);
        finish.dispose(); lamps.dispose();
        for (const geo of [shape.body, shape.head, shape.brake, shape.wheel, ...shape.doors]) geo.dispose();
      }
    }
  };
}
