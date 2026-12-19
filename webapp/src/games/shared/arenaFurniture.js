import * as THREE from 'three';

// The two axes form a clockwise contour when seen from above. Each row
// describes a horizontal cross-section. Tube profiles can taper, shift and
// bend independently. A single indexed buffer serves each surface finish.
function batch(T) {
  const positions = [],
    colours = [],
    uv = [],
    indices = [];
  function loft(contour, rows, curve = 0) {
    const count = contour.length,
      first = positions.length / 3;
    for (let j = 0; j < rows.length; j++) {
      const [height, rx, rz, tone, x = 0, z = 0] = rows[j];
      const start = first + j * count;
      for (let i = 0; i < count; i++) {
        const [u, v] = contour[i];
        positions.push(x + u * rx, height, z + v * rz + curve * u * u);
        colours.push(tone, tone, tone);
        uv.push(0.5 + u * 0.5, j / (rows.length - 1));
        if (j === 0) continue;
        const a = start + i,
          b = start + ((i + 1) % count);
        indices.push(a - count, b - count, a, a, b - count, b);
      }
    }
    const last = first + (rows.length - 1) * count;
    for (let i = 1; i < count - 1; i++) {
      indices.push(first, first + i + 1, first + i, last, last + i, last + i + 1);
    }
  }
  function mount(root, name, material) {
    const geometry = new T.BufferGeometry();
    for (const [key, values, size] of [
      ['position', positions, 3],
      ['color', colours, 3],
      ['uv', uv, 2]
    ]) {
      geometry.setAttribute(key, new T.Float32BufferAttribute(values, size));
    }
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    material.vertexColors = true;
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  return { loft, mount };
}

const ring = (count, power = 1) => {
  const curve = (v) => (Math.abs(v) < 1e-8 ? 0 : Math.sign(v) * Math.abs(v) ** power);
  return Array.from({ length: count }, (_, i) => {
    const a = (i * 2 * Math.PI) / count;
    return [curve(Math.sin(a)), curve(Math.cos(a))];
  });
};
const cushion = ring(24, 0.44);
const rounded = ring(16, 0.31);
const post = ring(8, 0.5);
const turned = ring(24);

export function arenaChairStyle(id = '') {
  if (/slate|teal|frost|ice|modern|school|silver|ocean/i.test(id)) return 'studio';
  if (/amber|leather|wood|dining|gallinera|classic|chestnut/i.test(id)) return 'classic';
  return 'club';
}

// All dimensions are in the host's unscaled local space. The centre of
// the cushion is (0,seatY,0) and +Z faces the board. The parent owns yaw.
export function buildArenaChair({
  style = 'club',
  tailoring = null,
  width = 0.62,
  depth = 0.6,
  floorY = 0,
  seatY = 0.46,
  backHeight = 0.57,
  seatColor = '#8b0000',
  legColor = '#1f1f1f'
} = {}) {
  if (
    ![width, depth, backHeight, seatY, floorY].every(Number.isFinite) ||
    Math.min(width, depth, backHeight, seatY - floorY) <= 0
  )
    throw new RangeError('Invalid arena chair dimensions');
  const group = new THREE.Group();
  group.name = 'Arena chair · ' + style;
  group.userData.arenaChair = { style, width, depth, floorY, seatY, backHeight, ...(tailoring ? { tailoring } : {}) };
  const pad = batch(THREE),
    frame = batch(THREE);
  const h = seatY - floorY,
    w = width,
    d = depth,
    b = backHeight;
  const classic = style === 'classic',
    swivel = style === 'club';
  const seat = new THREE.MeshStandardMaterial({ color: seatColor, roughness: swivel ? 0.45 : 0.66, metalness: 0.04 });
  const leg = new THREE.MeshStandardMaterial({
    color: legColor,
    roughness: classic ? 0.38 : 0.29,
    metalness: classic ? 0.12 : 0.52
  });
  const rx = w * (classic ? 0.495 : 0.465);
  // Rolled waterfall lip and piping. Keep the top flat at the hip datum.
  pad.loft(cushion, [
    [seatY - 0.201 * h, rx * 0.91, 0.407 * d, 0.4],
    [seatY - 0.162 * h, rx, 0.467 * d, 0.78],
    [seatY - 0.097 * h, rx, 0.492 * d, 1],
    [seatY - 0.083 * h, rx * 1.009, 0.495 * d, 1.65],
    [seatY - 0.069 * h, rx, 0.492 * d, 0.85],
    [seatY - 0.016 * h, rx * 0.95, 0.464 * d, 1.07],
    [seatY, rx * 0.83, 0.42 * d, 0.96]
  ]);
  frame.loft(rounded, [
    [seatY - 0.25 * h, 0.36 * w, 0.355 * d, 0.55],
    [seatY - 0.215 * h, 0.433 * w, 0.418 * d, 1.75],
    [seatY - 0.178 * h, 0.435 * w, 0.42 * d, 0.92]
  ]);
  // Curved back shell, with either a lumbar gap or a winged headrest.
  const bottom = classic ? 0.27 : swivel ? -0.04 : 0.15;
  const join = swivel ? 0.64 : 0.77;
  pad.loft(
    cushion,
    [
      [seatY + bottom * b, 0.36 * w, 0.046 * d, 0.45, 0, -0.36 * d],
      [seatY + (bottom + 0.055) * b, 0.438 * w, 0.083 * d, 0.88, 0, -0.367 * d],
      [seatY + join * b, 0.45 * w, 0.076 * d, 1.06, 0, -0.415 * d],
      [seatY + 0.91 * b, 0.427 * w, 0.072 * d, 1.12, 0, -0.426 * d],
      [seatY + 0.955 * b, 0.406 * w, 0.071 * d, 1.56, 0, -0.425 * d],
      [seatY + b, 0.373 * w, 0.042 * d, 0.93, 0, -0.427 * d]
    ],
    d * (swivel ? 0.127 : 0.074)
  );
  for (const s of [-1, 1]) {
    if (!swivel) {
      frame.loft(post, [
        [seatY - 0.188 * h, 0.032 * w, 0.042 * d, 0.67, s * 0.308 * w, -0.343 * d],
        [seatY + 0.16 * b, 0.032 * w, 0.042 * d, 1.64, s * 0.326 * w, -0.369 * d],
        [seatY + 0.49 * b, 0.036 * w, 0.039 * d, 0.92, s * 0.372 * w, -0.371 * d]
      ]);
    }
    if (!classic || tailoring) {
      pad.loft(rounded, [
        [seatY + 0.306 * b, 0.037 * w, 0.245 * d, 0.4, s * 0.444 * w, -0.07 * d],
        [seatY + 0.34 * b, 0.056 * w, 0.283 * d, 1, s * 0.444 * w, -0.07 * d],
        [seatY + 0.393 * b, 0.055 * w, 0.28 * d, 1.22, s * 0.444 * w, -0.07 * d],
        [seatY + 0.409 * b, 0.042 * w, 0.267 * d, 0.96, s * 0.444 * w, -0.07 * d]
      ]);
      frame.loft(rounded, [
        [seatY - 0.211 * h, 0.032 * w, 0.143 * d, 0.66, s * 0.387 * w, -0.027 * d],
        [seatY - 0.158 * h, 0.033 * w, 0.15 * d, 1.28, s * 0.46 * w, -0.027 * d],
        [seatY + 0.31 * b, 0.026 * w, 0.115 * d, 0.93, s * 0.458 * w, -0.046 * d]
      ]);
    }
    if (classic) {
      for (const end of [-1, 1])
        frame.loft(post, [
          [floorY, 0.03 * w, 0.031 * d, 0.62, s * 0.423 * w, end * 0.421 * d],
          [floorY + 0.049 * h, 0.033 * w, 0.035 * d, 2.08, s * 0.418 * w, end * 0.415 * d],
          [floorY + 0.068 * h, 0.03 * w, 0.032 * d, 0.8, s * 0.417 * w, end * 0.414 * d],
          [seatY - 0.195 * h, 0.05 * w, 0.05 * d, 1.24, s * 0.35 * w, end * 0.341 * d]
        ]);
    } else if (!swivel) {
      frame.loft(rounded, [
        [floorY, 0.031 * w, 0.433 * d, 0.52, s * 0.388 * w],
        [floorY + 0.037 * h, 0.037 * w, 0.445 * d, 1.76, s * 0.388 * w],
        [floorY + 0.084 * h, 0.035 * w, 0.43 * d, 1.08, s * 0.388 * w]
      ]);
      for (const end of [-1, 1])
        frame.loft(post, [
          [floorY + 0.04 * h, 0.029 * w, 0.038 * d, 1.02, s * 0.388 * w, end * 0.396 * d],
          [seatY - 0.201 * h, 0.03 * w, 0.052 * d, 1.68, s * 0.388 * w, end * 0.307 * d]
        ]);
    }
  }
  if (swivel) {
    frame.loft(turned, [
      [floorY, 0.412 * w, 0.412 * d, 0.54],
      [floorY + 0.032 * h, 0.423 * w, 0.423 * d, 1.8],
      [floorY + 0.065 * h, 0.414 * w, 0.414 * d, 1.39],
      [floorY + 0.112 * h, 0.147 * w, 0.147 * d, 0.83],
      [floorY + 0.149 * h, 0.103 * w, 0.103 * d, 1.3],
      [floorY + 0.49 * h, 0.103 * w, 0.103 * d, 0.7],
      [floorY + 0.51 * h, 0.084 * w, 0.084 * d, 1.94],
      [floorY + 0.706 * h, 0.084 * w, 0.084 * d, 2.04],
      [seatY - 0.235 * h, 0.239 * w, 0.239 * d, 0.93]
    ]);
    // Separate padded back channels. Follow the wrap of the outer shell.
    for (let k = -2; !tailoring && k <= 2; k++) {
      const x = k * 0.147 * w,
        z = (0.012 * k * k - 0.29) * d;
      pad.loft(rounded, [
        [seatY + 0.084 * b, 0.058 * w, 0.03 * d, 0.56, x, z],
        [seatY + 0.142 * b, 0.073 * w, 0.049 * d, 1.01, x, z],
        [seatY + 0.829 * b, 0.073 * w, 0.05 * d, 1.02, x, z - 0.051 * d],
        [seatY + 0.888 * b, 0.062 * w, 0.025 * d, 0.71, x, z - 0.05 * d]
      ]);
    }
  }
  if (tailoring) {
    // Individually sculpted upholstery profiles. All occupy the upper back,
    // never the seat contact point, and remain in the same mesh batch.
    const profiles = {
      channel: [5, .061, .026, .83, .026, 1.18], saddle: [2, .151, .042, .84, .047, 1.23],
      scallop: [3, .103, .034, .71, .14, 1.16], arch: [1, .342, .039, .9, .06, 1.21],
      tuft: [4, .081, .031, .68, .18, 1.37], linear: [7, .04, .017, .87, .015, 1.11],
      wing: [3, .09, .047, .88, .09, 1.22], quilt: [6, .048, .022, .78, .075, 1.27],
      double: [2, .153, .028, .74, .04, 1.13], stitch: [3, .074, .022, .92, .05, 1.25]
    };
    const [count, span, relief, upper, crown, tone] = profiles[tailoring] ?? profiles.channel;
    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0 : (2 * i / (count - 1) - 1);
      const x = (.36 - span) * u * w;
      const peak = upper - crown * u * u;
      const end = (tailoring === 'tuft' || tailoring === 'quilt') ? .23 + .034 * (i % 2) : .27;
      const baseZ = (-.313 + .041 * u * u) * d;
      pad.loft(rounded, [
        [seatY + end * b, span * .84 * w, relief * .71 * d, .84, x, baseZ],
        [seatY + (end + .045) * b, span * w, relief * d, tone, x, baseZ],
        [seatY + (peak - .05) * b, span * .93 * w, relief * d, tone, x, baseZ - .033 * d],
        [seatY + peak * b, span * .74 * w, relief * .64 * d, .84, x, baseZ - .038 * d]
      ]);
    }
  }
  pad.mount(group, 'Tailored upholstery', seat);
  frame.mount(group, 'Chair frame and feet', leg);
  return { chairTemplate: group, materials: { seat, leg, upholstery: [seat], metal: [leg] }, preserveOriginal: false };
}

const supports = { classicOctagon: 'fluted', grandOval: 'twin', diamondEdge: 'trestle', hexagonTable: 'spire' };

// Floor and slab datums are invariant. The older pedestal height preference
// adjusts the turned waist in between them, so changing shape cannot lift
// the playfield or leave the feet above the venue floor.
export function mountArenaPedestal(
  T,
  {
    group,
    shape,
    shapeId,
    style = supports[shapeId] || 'fluted',
    radius,
    floorY,
    underside,
    pedestalHeightScale,
    baseMat,
    trimMat
  }
) {
  const h = underside - floorY;
  if (!Number.isFinite(h) || h <= 0) throw new RangeError('Table floor must be below the slab');
  const wood = batch(T),
    metal = batch(T);
  const waist = Math.max(0.32, Math.min(0.64, pedestalHeightScale * 0.48));
  const y = (f) => floorY + f * h;
  const points = shape.extractPoints(6).shape;
  if (T.ShapeUtils.isClockWise(points)) points.reverse();
  const edge = points
    .filter((p, i) => !i || p.distanceToSquared(points[i - 1]) > 1e-14)
    .map((p) => [p.x / radius, -p.y / radius]);
  if (Math.hypot(edge[0][0] - edge.at(-1)[0], edge[0][1] - edge.at(-1)[1]) < 1e-6) edge.pop();
  // Two stepped bands follow the actual bevel, including the rounded
  // corners of Diamond Edge. A circular skirt would break the silhouette.
  const apron = [
    [0.87, 0.895, 0.48],
    [0.885, 0.949, 1.5],
    [0.903, 0.951, 2.4],
    [0.916, 0.941, 0.7],
    [0.956, 0.941, 0.65],
    [0.965, 0.977, 1.8],
    [1, 0.977, 0.86]
  ].map(([v, r, tone]) => [y(v), radius * r, radius * r, tone]);
  metal.loft(edge, apron);
  if (style === 'trestle') {
    for (const side of [-1, 1]) {
      const beam = (v, x, w, d, t) => [y(v), w * radius, d * radius, t, side * x * radius];
      wood.loft(rounded, [
        beam(0.026, 0.433, 0.069, 0.451, 0.61),
        beam(0.113, 0.421, 0.063, 0.425, 1.14),
        beam(waist, 0.301, 0.057, 0.303, 0.84),
        beam(0.765, 0.436, 0.067, 0.41, 1.32),
        beam(0.886, 0.452, 0.101, 0.478, 0.78)
      ]);
      metal.loft(rounded, [
        beam(0, 0.433, 0.08, 0.447, 0.56),
        beam(0.038, 0.433, 0.085, 0.462, 1.94),
        beam(0.065, 0.433, 0.077, 0.455, 1.23)
      ]);
    }
    wood.loft(rounded, [
      [y(0.226), 0.418 * radius, 0.052 * radius, 0.52],
      [y(0.316), 0.413 * radius, 0.052 * radius, 1.37]
    ]);
  } else {
    const count = style === 'twin' ? 2 : 1;
    const spire = style === 'spire';
    const profile = spire ? ring(6) : turned;
    for (let i = 0; i < count; i++) {
      const x = count === 2 ? (i ? 0.386 : -0.386) * radius : 0;
      const r = radius * (count === 2 ? 0.62 : 1);
      const around = (v, w, t) => [y(v), w * r, w * r, t, x];
      const neck = spire ? 0.132 : 0.209;
      wood.loft(profile, [
        around(0.05, 0.47, 0.65),
        around(0.14, 0.331, 1.18),
        around(0.2, 0.267, 0.92),
        around(waist, neck, 0.57),
        around(0.72, 0.264, 1.36),
        around(0.822, 0.401, 1.2),
        around(0.88, 0.438, 0.64)
      ]);
      for (const [lo, hi, w] of [
        [0, 0.075, 0.485],
        [0.16, 0.195, 0.324],
        [0.752, 0.786, 0.37],
        [0.826, 0.884, 0.465]
      ]) {
        metal.loft(profile, [
          around(lo, w * 0.94, 0.53),
          around(lo + (hi - lo) * 0.24, w, 2.1),
          around(lo + (hi - lo) * 0.81, w, 1.12),
          around(hi, w * 0.93, 0.69)
        ]);
      }
      if (style === 'fluted')
        for (let j = 0; j < 16; j++) {
          const a = (j * Math.PI) / 8;
          const rib = (v, d, w, t) => [y(v), w * r, w * r, t, Math.sin(a) * d * r, Math.cos(a) * d * r];
          wood.loft(post, [
            rib(0.194, 0.26, 0.019, 0.58),
            rib(waist, 0.21, 0.023, 1.93),
            rib(0.729, 0.263, 0.019, 1.31)
          ]);
        }
    }
  }
  group.userData.arenaPedestal = { style, floorY, underside };
  wood.mount(group, 'Table support · ' + style, baseMat);
  metal.mount(group, 'Apron, collars and feet', trimMat);
}
