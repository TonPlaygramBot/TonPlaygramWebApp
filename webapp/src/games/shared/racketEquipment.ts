import * as THREE from 'three';

// Distances are in court metres, measured from the centre of the gripping hand.
export const STRING_CENTRE = 0.5;
export const PADDLE_GRIP = 0.115;
export const RUBBER_FACE = 0.007;

type Section = [
  height: number,
  widthRadius: number,
  depthRadius: number,
  finish: number
];

// Closed elliptical sections along +Z. Each band has its own rim vertices so a
// veneer can meet the rubber at a sharp edge without a dark, interpolated lip.
function profile(
  sections: Section[],
  sides: number,
  inlay?: (i: number) => number
) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const paint = new THREE.Color();
  for (let j = 1; j < sections.length; j++) {
    const base = positions.length / 3;
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2;
      const [z, w, d] = sections[j - 1];
      const [end, x, y, finish] = sections[j];
      const c = Math.cos(angle),
        s = Math.sin(angle);
      positions.push(w * c, d * s, z, x * c, y * s, end);
      paint.setHex(inlay && finish === 0 ? inlay(i) : finish);
      colors.push(paint.r, paint.g, paint.b, paint.r, paint.g, paint.b);
      const a = base + i * 2,
        b = base + ((i + 1) % sides) * 2;
      if (w) indices.push(a, b, a + 1);
      if (x) indices.push(a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createTableTennisPaddle() {
  const paddle = new THREE.Group();
  const red = 0xd82a26,
    black = 0x202329;
  const blade = profile(
    [
      [-RUBBER_FACE, 0, 0, black],
      [-RUBBER_FACE, 0.077, 0.086, black],
      [-0.006, 0.078, 0.087, 0x323438],
      [-0.003, 0.078, 0.087, black],
      [-0.002, 0.078, 0.087, 0xd8a765],
      [-0.001, 0.078, 0.087, 0x874125],
      [0.002, 0.078, 0.087, 0xffdc95],
      [0.003, 0.078, 0.087, 0x9e6336],
      [0.006, 0.078, 0.087, 0xab1d1b],
      [RUBBER_FACE, 0.077, 0.086, 0xf54735],
      [RUBBER_FACE, 0, 0, red]
    ],
    36
  );
  const handle = profile(
    [
      [-0.169, 0, 0, 0x263342],
      [-0.169, 0.017, 0.011, 0x263342],
      [-0.166, 0.019, 0.013, 0xc9a273],
      [-0.161, 0.019, 0.013, 0x233847],
      [-0.158, 0.019, 0.013, 0xf2ca8a],
      [-0.108, 0.015, 0.011, 0],
      [-0.072, 0.017, 0.011, 0],
      [-0.061, 0.022, 0.009, 0],
      [-0.056, 0.023, 0.007, 0xd29c67],
      [-0.056, 0, 0, 0x99643b]
    ],
    16,
    (i) =>
      [
        0xb97a48, 0xc78951, 0xffdb97, 0x1a4555, 0x153243, 0x1a4555, 0xffdb97,
        0xc78951
      ][i % 8]
  );
  handle.rotateX(-Math.PI / 2);
  paddle.add(
    new THREE.Mesh(
      blade,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 })
    ),
    new THREE.Mesh(
      handle,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 })
    )
  );
  return paddle;
}

function stringBed() {
  // The two sets share the same displacement field, so they flex together
  // without moving the knots along the rim. No per-frame geometry allocation.
  const xyz: number[] = [],
    weight: number[] = [];
  for (const count of [16, 19]) {
    for (let i = 1; i <= count; i++) {
      const u = (2 * i) / (count + 1) - 1;
      const half = Math.sqrt(1 - u * u);
      for (let j = 0; j < 4; j++) {
        for (const end of [j, j + 1]) {
          const v = half * (end / 2 - 1);
          xyz.push(
            (count === 16 ? u : v) * 0.181,
            STRING_CENTRE + (count === 16 ? v : u) * 0.221,
            0
          );
          weight.push(Math.max(0, 1 - u * u - v * v));
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  const points = new THREE.Float32BufferAttribute(xyz, 3).setUsage(
    THREE.DynamicDrawUsage
  );
  geometry.setAttribute('position', points);
  const strings = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({
      color: 0xe6eada,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    })
  );
  let previous = 0;
  function updateStrings(age: number, reducedMotion: boolean) {
    const depth =
      !reducedMotion && age >= 0 && age < 0.11
        ? -0.018 * Math.cos(age * 99) * (1 - age / 0.11) ** 2
        : 0;
    if (depth === previous) return;
    previous = depth;
    for (let i = 0; i < weight.length; i++) points.setZ(i, depth * weight[i]);
    points.needsUpdate = true;
  }
  return { strings, updateStrings };
}

export function createTennisRacket(color: number) {
  const racket = new THREE.Group();
  const hoop = new THREE.MeshStandardMaterial({
    color,
    metalness: 0.28,
    roughness: 0.34,
    vertexColors: true
  });
  const frame = new THREE.TorusGeometry(0.181, 0.013, 8, 48);
  const tints: number[] = [];
  for (let i = 0; i < frame.attributes.position.count; i++) {
    const arc = i % 49;
    const tint =
      (arc >= 6 && arc <= 18) || (arc >= 32 && arc <= 40)
        ? 0.025
        : arc === 4 || arc === 20 || arc === 30 || arc === 42
          ? 0.15
          : 1;
    tints.push(tint, tint, tint);
  }
  frame.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
  frame.scale(1, 0.221 / 0.181, 1);
  frame.translate(0, STRING_CENTRE, 0);
  racket.add(new THREE.Mesh(frame, hoop));
  const trim = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.56
  });
  for (const edge of [-1, 1]) {
    const throat = profile(
      [
        [0, 0.014, 0.013, 0x152131],
        [0.035, 0.014, 0.013, 0x152131],
        [0.04, 0.014, 0.013, 0xe9eacf],
        [0.215, 0.011, 0.012, 0x263041]
      ],
      8
    );
    throat
      .rotateX(-Math.PI / 2)
      .rotateZ(-edge * 0.52)
      .translate(0, 0.132, 0);
    racket.add(new THREE.Mesh(throat, trim));
  }
  const grip: Section[] = [
    [-0.077, 0, 0, 0x293342],
    [-0.077, 0.025, 0.025, 0x293342],
    [-0.07, 0.026, 0.026, 0x162030],
    [-0.059, 0.022, 0.022, 0xd0d2d0]
  ];
  for (let i = 0; i < 9; i++) {
    const y = -0.058 + 0.021 * i;
    grip.push(
      [y + 0.018, 0.022, 0.022, 0xeeeede],
      [y + 0.021, 0.021, 0.021, 0xb5b8b7]
    );
  }
  grip.push(
    [0.145, 0.022, 0.022, 0x192233],
    [0.151, 0.015, 0.015, 0x475161],
    [0.151, 0, 0, 0x192233]
  );
  const { strings, updateStrings } = stringBed();
  racket.add(
    new THREE.Mesh(profile(grip, 8).rotateX(-Math.PI / 2), trim),
    strings
  );
  return { racket, hoop, updateStrings };
}
