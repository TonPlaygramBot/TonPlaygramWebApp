import * as T from 'three';
import type { BusinessDoor } from '../../../tirana-street-life/businessDoor.mjs';
import { calibrateHumanoidFist, solveHumanoidGrip } from '../humanoidHands.mjs';
import type { BusinessRoom } from './BusinessRoom';

const graphite = 0x202832,
  enamel = 0x3d5262,
  steel = 0xbbc6cc,
  amber = 0xf8bc4e,
  rubber = 0x202226;
const hubX = 0.025,
  hubZ = -1.735,
  worktop = 0.974,
  handleHeight = worktop + 0.165;

// Artist-built work area, not a survey of a named garage. Use the same
// floor, glass, clearance and small material batches as the other rooms.
export function furnishGarage(room: BusinessRoom, door: BusinessDoor) {
  const bike = door.trade === 'motorcycle_repair';
  const paint = bike ? 0xd66027 : room.random() < 0.5 ? 0xa62c27 : 0x235784;
  const { box } = room;
  const part = room.part.bind(room);
  const metal = (x: number, y: number, z: number, w: number, h: number, d: number) =>
    part('metal', steel, x, y, z, w, h, d);
  const round = (c: number, x: number, y: number, z: number, d: number, h: number) =>
    part('round', c, x, y, z, d, h, d);

  // Back rail with individually hanging spanners and covered storage.
  part('wall', enamel, 0, 1.54, -3.215, 5.32, 3.08, 0.16);
  box(graphite, 0, 2.53, -3.09, 2.82, 0.55, 0.08);
  room.sign(door.name || (bike ? 'Servis motorësh' : 'Autoservis'), 0, 2.53, -3.046, 2.7, 0.46);
  for (const side of [-1, 1]) {
    const x = side * 1.53;
    box(graphite, x, 1.44, -3.101, 1.92, 1.14, 0.064);
    box(paint, x, 1.92, -3.04, 1.92, 0.061, 0.05);
    part('glow', 0xe5f7ff, x, 1.88, -3.04, 1.84, 0.018, 0.045);
    for (let i = 0; i < 8; i++) {
      const dx = side * (0.744 + i * 0.215),
        length = 0.225 + i * 0.046;
      metal(dx, 1.78, -3.032, 0.02, 0.02, 0.09);
      part('ring', steel, dx, 1.75, -3.022, 0.086, 0.086, 0.09);
      metal(dx, 1.713 - length / 2, -3.022, 0.032, length, 0.02);
      metal(dx, 1.71 - length, -3.022, 0.094, 0.045, 0.021);
      for (const a of [-1, 1]) metal(dx + a * 0.036, 1.669 - length, -3.022, 0.024, 0.058, 0.021);
    }
    box(paint, x, 0.42, -2.936, 1.92, 0.84, 0.39);
    metal(x, 0.84, -2.936, 1.94, 0.06, 0.41);
    for (const a of [-1, 1]) {
      box(graphite, x + a * 0.254, 2.87, -1.53, 0.017, 0.45, 0.017);
      metal(x + a * 0.06, 0.49, -2.714, 0.022, 0.24, 0.065);
    }
    box(graphite, x, 2.656, -1.53, 1.39, 0.084, 0.2);
    part('glow', 0xe0f6ff, x, 2.61, -1.53, 1.354, 0.016, 0.16);
    // Painted queue stripes end at the clear passenger aisle.
    box(amber, side * 1.389, 0.003, 1.02, 0.046, 0.004, 3.76);
  }

  room.footprint(0, -1.56, 4.62, 0.735);
  box(graphite, 0, 0.46, -1.56, 4.58, 0.92, 0.68);
  metal(0, worktop - 0.03, -1.56, 4.62, 0.06, 0.735);
  for (let i = -2; i <= 2; i++) {
    for (let j = 0; j < 5; j++) {
      const y = 0.209 + j * 0.157;
      box(paint, i * 0.897, y, -1.21, 0.88, 0.144, 0.035);
      metal(i * 0.897, y + 0.046, -1.179, 0.743, 0.02, 0.035);
    }
  }

  // The service part lies flush on the mat. Both rigs and the visible
  // socket rotate around this very same axle in room metres.
  box(rubber, 0, worktop + 0.003, -1.596, 1.038, 0.006, 0.654);
  const diameter = bike ? 0.28 : 0.338;
  round(graphite, hubX, worktop + 0.019, hubZ, diameter, 0.026);
  round(steel, hubX, worktop + 0.037, hubZ, diameter, 0.01);
  round(enamel, hubX, worktop + 0.059, hubZ, 0.167, 0.034);
  for (let j = 0; j < 16; j++) {
    const a = (j * Math.PI) / 8;
    round(
      graphite,
      hubX + Math.cos(a) * diameter * 0.412,
      worktop + 0.043,
      hubZ + Math.sin(a) * diameter * 0.412,
      0.013,
      0.003
    );
    if (j % 4 === 0)
      round(steel, hubX + Math.cos(a) * 0.056, worktop + 0.083, hubZ + Math.sin(a) * 0.056, 0.022, 0.016);
  }
  round(steel, hubX, worktop + 0.12, hubZ, 0.043, 0.088);
  // Parts tray and a graduated set of sockets.
  box(enamel, 0.893, worktop + 0.02, -1.51, 0.637, 0.04, 0.221);
  for (let i = 0; i < 8; i++) {
    const x = 0.643 + 0.07 * i,
      d = 0.031 + 0.004 * i;
    round(steel, x, worktop + 0.064, -1.507, d, 0.05);
    round(graphite, x, worktop + 0.09, -1.507, d * 0.68, 0.003);
  }

  // Tyres stand on two twin-rail racks. Narrow tyres for motorbikes.
  room.footprint(-2.17, 0.66, 0.9, 3.22);
  const wheelCount = bike ? 2 : 3;
  for (const z of [-0.952, 0.119, 1.191, 2.26])
    for (const x of [-2.548, -1.793]) metal(x, 1.007, z, 0.049, 2.014, 0.049);
  for (const z of [-0.417, 0.655, 1.727]) {
    for (const y of [0.114, 1.089]) {
      box(enamel, -2.17, y, z, 0.866, 0.078, 1.065);
      for (let i = 0; i < wheelCount; i++) {
        const x = -1.9 - i * 0.247;
        const depth = bike ? 0.78 : 1.14;
        part('ring', rubber, x, y + 0.384, z, 0.69, 0.69, depth, 0, Math.PI / 2);
        if (i === 0) {
          part('ring', steel, x, y + 0.384, z, 0.46, 0.46, 0.52, 0, Math.PI / 2);
          for (let j = 0; j < (bike ? 8 : 4); j++)
            part(
              'metal',
              steel,
              x,
              y + 0.384,
              z,
              0.067,
              0.347,
              bike ? 0.012 : 0.031,
              (j * Math.PI) / (bike ? 8 : 4)
            );
        }
      }
    }
  }
  // Slotted parts bins above a mobile tool chest on the opposite wall.
  room.footprint(2.187, 0.751, 0.847, 3.36);
  box(graphite, 2.238, 0.531, 0.751, 0.746, 0.987, 3.345);
  for (let i = 0; i < 4; i++) {
    const z = -0.481 + 0.82 * i;
    for (let j = 0; j < 5; j++) {
      const y = 0.215 + 0.174 * j;
      box(enamel, 1.845, y, z, 0.039, 0.163, 0.798);
      metal(1.818, y + 0.05, z, 0.044, 0.023, 0.68);
    }
    for (let j = 0; j < 3; j++) {
      const y = 1.28 + 0.377 * j;
      box(j === 0 ? paint : enamel, 2.41, y, z, 0.48, 0.23, 0.784);
      box(graphite, 2.41, y + 0.118, z, 0.429, 0.01, 0.742);
      box(0xf6e8cf, 2.165, y, z, 0.014, 0.08, 0.24);
      metal(2.415, y - 0.137, z, 0.57, 0.044, 0.818);
    }
  }
}

// One local mesh, hidden until the shared skin is ready. No independent
// animation loop. BusinessAttendant also freezes the tool on reduced motion.
export function mechanicWork(room: BusinessRoom) {
  const profile = [
    [0, 0],
    [0.023, 0],
    [0.023, 0.038],
    [0.011, 0.06],
    [0.011, 0.149],
    [0.019, 0.158],
    [0.021, 0.274],
    [0.017, 0.283],
    [0, 0.286]
  ];
  const grip = new T.Mesh(
    new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      12
    ).rotateZ(Math.PI / 2),
    new T.MeshStandardMaterial({ color: 0xd25920, roughness: 0.4 })
  );
  grip.name = 'Bench ratchet';
  grip.position.set(hubX, handleHeight, hubZ);
  grip.visible = false;
  room.group.add(grip);
  const support = new T.Vector3(0.14, worktop + 0.076, hubZ - 0.022);
  const along = new T.Vector3(0, 0, 1),
    normal = new T.Vector3(0, -1, 0),
    hand = new T.Vector3();
  let rest: T.Quaternion;
  return (root: T.Group, bones: Map<string, T.Bone>, elapsed: number, x: number, z: number) => {
    const head = bones.get('head')!;
    if (!grip.visible) {
      rest = head.quaternion.clone();
      calibrateHumanoidFist(bones, 'left');
      calibrateHumanoidFist(bones, 'right');
      bones.get('spine1')?.rotateX(0.131);
      solveHumanoidGrip(root, bones, 'left', support, along, normal, 0.092);
    }
    const phase = elapsed % 5;
    const sweep = Math.min(phase, 3.36);
    const angle = Math.cos((sweep * 8 * Math.PI) / 3.36) * 0.36;
    grip.rotation.y = angle;
    hand.set(-0.221, 0.035, 0).applyQuaternion(grip.quaternion).add(grip.position);
    along.set(0, 0, 1).applyQuaternion(grip.quaternion);
    solveHumanoidGrip(root, bones, 'right', hand, along, normal, grip.visible ? 0 : 0.78);
    grip.visible = true;
    const glance = T.MathUtils.smoothstep(phase, 3.3, 3.85) - T.MathUtils.smoothstep(phase, 4.33, 4.96);
    head.quaternion.copy(rest);
    head.rotateX(0.62 - glance * 0.65);
    head.rotateY(T.MathUtils.lerp(-0.18, T.MathUtils.clamp(Math.atan2(x, z), -0.47, 0.47), glance));
  };
}
