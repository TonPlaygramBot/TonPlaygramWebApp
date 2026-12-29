import * as T from 'three';
import type { BusinessDoor } from '../../../tirana-street-life/businessDoor.mjs';
import { calibrateHumanoidFist, solveHumanoidGrip } from '../humanoidHands.mjs';
import type { BusinessRoom } from './BusinessRoom';

const oak = 0xdfac73,
  espresso = 0x422a25,
  brass = 0xe1b675,
  linen = 0xffefd5,
  ink = 0x203238;
const pad = -0.326,
  paper = -0.103,
  workZ = -1.685,
  top = 1.04,
  contact = top + 0.031;

// Two imagined reception areas. The mapped trade selects the layout, the
// mapped name stays on the wall. No room numbers, availability or prices.
export function furnishLobby(
  r: BusinessRoom,
  door: BusinessDoor,
  plant: (x: number, z: number, y: number, flowers?: boolean) => void
) {
  const hostel = door.trade === 'hostel';
  const colour = hostel ? (r.random() < 0.5 ? 0x285661 : 0x264768) : r.random() < 0.5 ? 0x34554b : 0x763f36;
  const contrast = hostel ? 0xe7ae55 : 0xb65b3d;
  const { box } = r;
  const part = r.part.bind(r);
  const wood = (x: number, y: number, z: number, w: number, h: number, d: number) =>
    part('wood', oak, x, y, z, w, h, d);
  const cylinder = (c: number, x: number, y: number, z: number, w: number, h: number) =>
    part('round', c, x, y, z, w, h, w);

  part('wall', colour, 0, 1.54, -3.19, 5.33, 3.08, 0.18);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) wood(side * (1.42 + i * 0.095), 1.55, -3.05, 0.054, 3.1, 0.11);
    // Paired brass pendants with opal diffusers.
    const x = side * 1.53;
    cylinder(espresso, x, 2.73, -1.53, 0.018, 0.74);
    cylinder(brass, x, 2.37, -1.53, 0.14, 0.14);
    part('fruit', linen, x, 2.19, -1.53, 0.37, 0.37, 0.37);
    cylinder(brass, x, 2.17, -1.53, 0.374, 0.028);
    plant(2.14 * side, 2.74, 0);
    r.footprint(2.14 * side, 2.74, 0.43, 0.43);
  }
  box(espresso, 0, 2.34, -3.05, 2.69, 0.51, 0.074);
  r.sign(door.name || 'Recepsion', 0, 2.34, -3.008, 2.64, 0.448);

  // Key cabinet. Deliberately leave a few hooks empty.
  wood(-0.94, 1.46, -3.026, 0.83, 0.95, 0.142);
  box(espresso, -0.94, 1.46, -2.946, 0.76, 0.87, 0.025);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const x = -1.21 + i * 0.18,
        y = 1.83 - j * 0.28;
      box(brass, x, y, -2.907, 0.018, 0.018, 0.054);
      if (r.random() < 0.24) continue;
      part('ring', brass, x, y - 0.026, -2.9, 0.077, 0.077, 0.055);
      box(linen, x, y - 0.105, -2.9, 0.072, 0.111, 0.018);
      box(brass, x + 0.043, y - 0.103, -2.91, 0.012, 0.128, 0.017);
    }
  for (let j = 0; j < 2; j++) {
    const y = 1.02 + j * 0.46;
    wood(0.93, y, -2.94, 0.83, 0.046, 0.3);
    for (let i = 0; i < (j ? 4 : 8); i++) {
      const h = 0.22 + r.random() * 0.121,
        x = 0.61 + 0.086 * i;
      box([linen, oak, contrast, colour][(i + j) % 4], x, y + 0.023 + h / 2, -2.94, 0.081, h, 0.241);
      box(brass, x, y + 0.084, -2.813, 0.066, 0.015, 0.014);
    }
  }
  plant(1.114, -2.934, 1.504, true);

  // Fluted desk, stone top, brass bell and open register.
  r.footprint(0, -1.51, 3.5, 0.66);
  box(espresso, 0, 0.48, -1.51, 3.39, 0.96, 0.58);
  for (let i = -21; i <= 21; i++) wood(i * 0.078, 0.515, -1.213, 0.059, 0.82, 0.061);
  box(brass, 0, 0.105, -1.18, 3.39, 0.034, 0.031);
  box(linen, 0, top - 0.04, -1.51, 3.5, 0.08, 0.66);
  part('glow', 0xffdc93, 0, 0.951, -1.2, 3.37, 0.017, 0.045);
  r.sign('RECEPSION', 0, 0.58, -1.177, 1.56, 0.27);
  cylinder(ink, 0.567, top + 0.018, -1.36, 0.154, 0.036);
  part('fruit', brass, 0.567, top + 0.04, -1.36, 0.135, 0.118, 0.135);
  cylinder(brass, 0.567, top + 0.111, -1.36, 0.019, 0.034);
  cylinder(ink, 0.567, top + 0.13, -1.36, 0.044, 0.011);
  plant(-1.36, -1.5, top, true);
  for (let i = 0; i < 3; i++) {
    const x = 0.924 + i * 0.17;
    box([colour, contrast, oak][i], x, top + 0.13, -1.43, 0.16, 0.26, 0.05, -0.14);
    box(linen, x, top + 0.16, -1.403, 0.123, 0.08, 0.008, -0.14);
  }
  box(espresso, 1.094, top + 0.025, -1.425, 0.556, 0.05, 0.176);
  box(espresso, 0, top + 0.006, workZ, 0.463, 0.012, 0.299);
  for (const side of [-1, 1]) {
    box(linen, 0.112 * side, contact - 0.01, workZ, 0.214, 0.02, 0.283);
    for (let j = -4; j <= 4; j++)
      box(0xbcb4a3, 0.112 * side, contact + 0.001, workZ + 0.03 * j, 0.176, 0.001, 0.0025);
  }
  // Old entries, with the working line left clear.
  for (const row of [-3, -2, 2, 3]) {
    let x = -0.191;
    for (let i = 0; i < 4; i++) {
      const w = 0.017 + r.random() * 0.018;
      box(ink, x + w / 2, contact + 0.001, workZ + 0.03 * row + 0.009, w, 0.001, 0.005, 0, r.random() * 0.14);
      x += w + 0.009;
    }
  }
  box(ink, pad, top + 0.014, workZ, 0.156, 0.028, 0.156);
  box(0x2e3d69, pad, contact - 0.001, workZ, 0.134, 0.006, 0.134);

  // Woven runner with stepped borders and a repeat of nested diamonds.
  box(colour, 0, 0.009, 0.98, 1.68, 0.01, 3.74);
  for (const side of [-1, 1]) {
    for (const dx of [0.737, 0.796]) box(brass, side * dx, 0.015, 0.98, 0.016, 0.002, 3.64);
    for (let i = 0; i < 18; i++)
      box(linen, side * 0.61, 0.015, -0.712 + 0.199 * i, 0.064, 0.002, 0.064, 0, Math.PI / 4);
  }
  for (let j = 0; j < 4; j++)
    for (const [i, w] of [0.584, 0.515, 0.345, 0.223, 0.108].entries())
      box(
        [linen, contrast, oak, colour, linen][i],
        0,
        0.015 + i * 0.001,
        -0.343 + j * 0.883,
        w,
        0.001,
        w,
        0,
        Math.PI / 4
      );

  // Sofa and framed landscape on the left.
  r.footprint(-2.127, 0.684, 0.86, 2.58);
  wood(-2.127, 0.192, 0.684, 0.737, 0.34, 2.45);
  box(colour, -2.46, 0.726, 0.684, 0.242, 0.861, 2.55, 0, 0, 0.105);
  for (const side of [-1, 1]) {
    box(colour, -2.112, 0.45, 0.684 + side * 0.55, 0.795, 0.213, 1.09);
    box(colour, -2.121, 0.524, 0.684 + side * 1.19, 0.842, 0.415, 0.166);
    box(
      side < 0 ? contrast : linen,
      -2.269,
      0.757,
      0.684 + side * 0.785,
      0.211,
      0.452,
      0.488,
      side * 0.24,
      0,
      0.232
    );
  }
  box(espresso, -2.638, 1.955, 0.684, 0.103, 1.21, 2.28);
  box(linen, -2.58, 1.955, 0.684, 0.027, 1.139, 2.195);
  box(0x84a6aa, -2.56, 1.955, 0.684, 0.021, 0.979, 2.057);
  part('fruit', 0xffcc7e, -2.54, 2.172, 1.293, 0.029, 0.302, 0.302);
  for (let i = 0; i < 21; i++) {
    const h = 0.25 + 0.28 * Math.abs(Math.sin(0.37 * i)) + 0.137 * r.random();
    box(colour, -2.526, 1.466 + h / 2, -0.296 + 0.098 * i, 0.018, h, 0.1);
  }

  if (hostel) {
    // Vented luggage lockers and a low bench.
    r.footprint(2.281, 0.648, 0.655, 2.902);
    box(ink, 2.281, 1.118, 0.648, 0.655, 2.236, 2.902);
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 2; j++) {
        const z = -0.5 + 0.574 * i,
          y = 0.603 + 1.081 * j;
        box((i + j) % 3 ? colour : contrast, 1.942, y, z, 0.041, 1.054, 0.547);
        box(brass, 1.904, y, z + 0.18, 0.055, 0.157, 0.046);
        for (let k = 0; k < 3; k++) box(ink, 1.918, y + 0.304 + 0.04 * k, z, 0.012, 0.017, 0.289);
      }
    r.footprint(1.677, 0.645, 0.445, 1.49);
    for (const z of [0.047, 1.243]) box(ink, 1.677, 0.22, z, 0.407, 0.44, 0.039);
    wood(1.677, 0.466, 0.645, 0.445, 0.052, 1.49);
  } else {
    // Two hanging textiles above the luggage echo the runner.
    for (const z of [-0.241, 0.683]) {
      box(espresso, 2.618, 2.565, z, 0.054, 0.049, 0.842);
      box(colour, 2.619, 1.964, z, 0.028, 1.181, 0.706);
      for (const side of [-1, 1]) {
        box(brass, 2.601, 1.964, z + 0.31 * side, 0.014, 1.181, 0.017);
        for (const [i, w] of [0.343, 0.294, 0.164].entries())
          box(
            [linen, contrast, colour][i],
            2.601 - 0.002 * i,
            1.964 + 0.258 * side,
            z,
            0.002,
            w,
            w,
            Math.PI / 4
          );
      }
      for (let i = -6; i <= 6; i++) box(oak, 2.619, 1.324, z + i * 0.053, 0.018, 0.114, 0.02);
    }
    // A pair of wheeled cases and a lamp table by the window.
    const x = 2.051;
    for (const [i, z] of [-0.217, 0.541].entries()) {
      const h = 0.76 - i * 0.18;
      r.footprint(x, z, 0.412, 0.682);
      for (const dx of [-0.142, 0.142])
        for (const dz of [-0.254, 0.254]) part('fruit', ink, x + dx, 0.059, z + dz, 0.11, 0.111, 0.103);
      box(i ? contrast : colour, x, 0.1 + h / 2, z, 0.412, h, 0.682);
      for (let j = -3; j <= 3; j++)
        box(espresso, x - 0.206, 0.1 + h / 2, z + 0.08 * j, 0.015, h - 0.113, 0.013);
      box(ink, x, 0.1 + h / 2, z, 0.024, h + 0.009, 0.694);
      box(brass, x, 0.044 + h, z + 0.352, 0.033, 0.065, 0.019);
      for (const dz of [-0.086, 0.086]) cylinder(brass, x, 0.235 + h, z + dz, 0.022, 0.27);
      box(ink, x, 0.37 + h, z, 0.052, 0.041, 0.201);
    }
    r.footprint(x, 1.678, 0.73, 0.73);
    cylinder(espresso, x, 0.322, 1.678, 0.154, 0.638);
    cylinder(espresso, x, 0.033, 1.678, 0.536, 0.066);
    cylinder(oak, x, 0.657, 1.678, 0.73, 0.061);
    cylinder(brass, x, 0.712, 1.678, 0.23, 0.05);
    cylinder(brass, x, 1.06, 1.678, 0.036, 0.68);
    cylinder(linen, x, 1.426, 1.678, 0.525, 0.414);
    cylinder(brass, x, 1.229, 1.678, 0.53, 0.022);
  }
}

// The receptionist inks a stamp, presses a register entry, then looks up.
// Use world-space palm targets so both shared rigs meet the same worktop.
export function receptionWork(room: BusinessRoom) {
  const profile = [
    [0, 0],
    [0.04, 0],
    [0.04, 0.024],
    [0.015, 0.044],
    [0.015, 0.079],
    [0.035, 0.091],
    [0.031, 0.117],
    [0, 0.128]
  ];
  const stamp = new T.Mesh(
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      12
    ),
    new T.MeshStandardMaterial({ color: 0xa3422c, roughness: 0.43 })
  );
  stamp.name = 'Register stamp';
  stamp.visible = false;
  room.group.add(stamp);
  const forward = new T.Vector3(0, 0, 1),
    down = new T.Vector3(0, -1, 0),
    inward = new T.Vector3(1, 0, 0);
  const hand = new T.Vector3(),
    hold = new T.Vector3(0.166, contact + 0.032, workZ - 0.022);
  const smooth = T.MathUtils.smoothstep;
  let rest: T.Quaternion;
  return (root: T.Group, bones: Map<string, T.Bone>, t: number, x: number, z: number) => {
    const head = bones.get('head')!;
    if (!stamp.visible) {
      rest = head.quaternion.clone();
      calibrateHumanoidFist(bones, 'left');
      calibrateHumanoidFist(bones, 'right');
      bones.get('spine1')?.rotateX(0.104);
      solveHumanoidGrip(root, bones, 'left', hold, forward, down, 0.073);
    }
    const phase = t % 6;
    const travel = smooth(phase, 1, 2.14) - smooth(phase, 4.55, 5.7);
    const press =
      smooth(phase, 0.18, 0.61) -
      smooth(phase, 0.83, 1.24) +
      (smooth(phase, 1.95, 2.36) - smooth(phase, 2.68, 3.06));
    const glance = smooth(phase, 2.85, 3.55) - smooth(phase, 4.25, 4.89);
    const column = Math.floor(t / 6) % 2 ? paper - 0.04 : paper;
    stamp.position.set(T.MathUtils.lerp(pad, column, travel), contact + 0.113 * (1 - press), workZ);
    hand.copy(stamp.position).addScaledVector(inward, -0.033);
    hand.y += 0.086;
    solveHumanoidGrip(root, bones, 'right', hand, forward, inward, stamp.visible ? 0 : 0.79);
    stamp.visible = true;
    head.quaternion.copy(rest);
    head.rotateX(0.634 - 0.68 * glance);
    head.rotateY(
      T.MathUtils.lerp(-0.28 + 0.19 * travel, T.MathUtils.clamp(Math.atan2(x, z), -0.53, 0.53), glance)
    );
  };
}
