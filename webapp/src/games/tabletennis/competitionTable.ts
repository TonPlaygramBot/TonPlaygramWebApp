import * as THREE from 'three';
import {
  HALF_LENGTH, HALF_WIDTH, TABLE_HEIGHT, NET_HEIGHT, NET_POST_OUTSIDE
} from '../../../../shared/tabletennis/rules.js';

// ITTF Laws 2.1–2.2. Read the same metres as the collision engine.
const NET_TOP = TABLE_HEIGHT + NET_HEIGHT;
const POST_OUTSIDE = HALF_WIDTH + NET_POST_OUTSIDE;
const POST_WIDTH = 0.022;
const BOARD_THICKNESS = 0.025;
const APRON_HEIGHT = 0.051;
const FOOT_HEIGHT = 0.031;
// Slightly inset the leg ends into the apron so the frame is supported,
// even when depth precision is reduced on mobile.
const LEG_TOP = TABLE_HEIGHT - BOARD_THICKNESS - APRON_HEIGHT + 0.003;
const LEG_HEIGHT = LEG_TOP - FOOT_HEIGHT;
const LINE_WIDTH = 0.02;
const CENTRE_WIDTH = 0.003;
const NET_TAPE = 0.012;
const NET_OPENING = 0.011;
const FIBRE = 0.0010;

// Rounded manufactured edges on the existing hardware. Deform an indexed
// 3x3 box lattice toward a rounded cuboid; keep the exact authored outer
// dimensions, face centres, stock BoxGeometry parameters and mesh names.
// Those parameters are also the equipment batch key.
function hardwareBox(w: number, h: number, d: number, bevel: number) {
  const geometry = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  const p = geometry.attributes.position, n = geometry.attributes.normal;
  const r = Math.min(bevel, w / 2, h / 2, d / 2);
  const a = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / w, y = p.getY(i) / h, z = p.getZ(i) / d;
    // The interior lattice vertices are +/-1/6. Make the face interiors
    // planar; only the outer ring vertices contribute a rounded normal.
    const direction = (v: number) => Math.abs(v) < 0.25 ? 0 : Math.sign(v);
    a.set(direction(x), direction(y), direction(z)).normalize();
    p.setXYZ(i,
      Math.sign(x) * (w / 2 - r) + r * a.x,
      Math.sign(y) * (h / 2 - r) + r * a.y,
      Math.sign(z) * (d / 2 - r) + r * a.z);
    n.setXYZ(i, a.x, a.y, a.z);
  }
  return geometry;
}

// The clamp's handwheel uses a moulded twelve-lobe grip and softly tapered
// ends. Keep its original ten-sided proxy's exact outer X/Z/Y bounds and
// existing mounting position, so the surrounding metal and rubber still
// fit. A stock indexed CylinderGeometry retains normal equipment batching.
function clampKnobGeometry() {
  const r = 0.0085, height = 0.031, sides = 48, rings = 4;
  const g = new THREE.CylinderGeometry(r, r, height, sides, rings);
  const p = g.attributes.position, n = g.attributes.normal;
  const xEnvelope = Math.sin(2 * Math.PI / 5);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
    const angle = Math.atan2(x, z);
    const end = Math.abs(y) > height * 0.49;
    const flutes = 0.88 + 0.12 * (0.5 + 0.5 * Math.cos(angle * 12));
    const taper = end ? 0.79 : 1;
    const insetY = end || Math.abs(y) < 0.001 ? y : Math.sign(y) * (height / 2 - 0.0012);
    p.setXYZ(i, x * xEnvelope * flutes * taper, insetY, z * flutes * taper);
  }
  g.computeVertexNormals();
  // CylinderGeometry duplicates the radial UV seam. Their normals must
  // meet smoothly, but keep the cap/side hard normal boundary separate.
  const average = new THREE.Vector3(), other = new THREE.Vector3();
  for (let j = 0; j <= rings; j++) {
    const first = j * (sides + 1), last = first + sides;
    average.fromBufferAttribute(n, first).add(other.fromBufferAttribute(n, last)).normalize();
    n.setXYZ(first, average.x, average.y, average.z);
    n.setXYZ(last, average.x, average.y, average.z);
  }
  return g;
}

// Analytic box filtering keeps the real 1 mm weave from aliasing when
// the fibres become subpixel on a moving mobile camera. This is display
// only: the same binding, post, table dimensions and net rules remain.
function addFilteredWeave(group: THREE.Group, left: number, right: number) {
  const y0 = TABLE_HEIGHT + 0.0012, y1 = NET_TOP - NET_TAPE;
  const width = right - left, height = y1 - y0;
  const columns = Math.round(width / NET_OPENING);
  const rows = Math.round(height / NET_OPENING);
  const material = new THREE.MeshStandardMaterial({
    color: '#1b2329', roughness: 0.99, side: THREE.DoubleSide,
    transparent: true, depthWrite: false
  });
  // DoubleSide transparent rendering normally issues two passes. This
  // planar, zero-thickness surface only needs the original one draw.
  material.forceSinglePass = true;
  material.customProgramCacheKey = () => 'tt-net-area-filter-v1';
  material.onBeforeCompile = shader => {
    shader.uniforms.ttNetCells = { value: new THREE.Vector2(columns, rows) };
    shader.uniforms.ttNetFibre = { value: new THREE.Vector2(FIBRE * columns / width, FIBRE * rows / height) };
    shader.vertexShader = 'varying vec2 vTTNetUv;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>', '#include <uv_vertex>\n vTTNetUv = uv;');
    shader.fragmentShader = `
      varying vec2 vTTNetUv;
      uniform vec2 ttNetCells;
      uniform vec2 ttNetFibre;
      // Integral of a periodic stripe centred on integer coordinates.
      float ttNetIntegral(float t, float w) {
        float shifted=t+.5*w;
        return floor(shifted)*w+min(fract(shifted),w);
      }
      float ttNetCoverage(float t, float footprint, float w, float count) {
        float size=max(footprint,.0001);
        // The original explicit mesh omits the first and last full
        // boundary fibres; the matching posts and tape cover those edges.
        float lo=clamp(t-.5*size,.5,count-.5);
        float hi=clamp(t+.5*size,.5,count-.5);
        return clamp((ttNetIntegral(hi,w)-ttNetIntegral(lo,w))/size,0.,1.);
      }
    ` + shader.fragmentShader.replace('#include <alphamap_fragment>', `
      #include <alphamap_fragment>
      vec2 cell=vTTNetUv*ttNetCells;
      vec2 span=fwidth(cell);
      vec2 coverage=vec2(
        ttNetCoverage(cell.x,span.x,ttNetFibre.x,ttNetCells.x),
        ttNetCoverage(cell.y,span.y,ttNetFibre.y,ttNetCells.y)
      );
      diffuseColor.a *= coverage.x+coverage.y-coverage.x*coverage.y;
    `);
  };
  const net = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  net.name = 'Competition net weave';
  net.position.set((left + right) / 2, (y0 + y1) / 2, 0);
  net.receiveShadow = true;
  net.userData.softwareSeamStroke = false;
  group.add(net);
}

function addWeave(group: THREE.Group, left: number, right: number) {
  const y0 = TABLE_HEIGHT + 0.0012, y1 = NET_TOP - NET_TAPE;
  const vertices: number[] = [];
  const indices: number[] = [];
  const ribbon = (xl: number, xr: number, yl: number, yr: number, z: number) => {
    const i = vertices.length / 3;
    vertices.push(xl, yl, z, xr, yl, z, xr, yr, z, xl, yr, z);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const count = Math.round((right - left) / NET_OPENING);
  const rows = Math.round((y1 - y0) / NET_OPENING);
  for (let n = 1; n < count; n++) {
    const x = left + ((right - left) * n) / count;
    ribbon(x - FIBRE / 2, x + FIBRE / 2, y0, y1, -0.00025);
  }
  for (let n = 1; n < rows; n++) {
    const y = y0 + ((y1 - y0) * n) / rows;
    ribbon(left, right, y - FIBRE / 2, y + FIBRE / 2, 0.00025);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  const net = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({
    color: '#1b2329', roughness: 0.99, side: THREE.DoubleSide
  }));
  net.name = 'Competition net weave';
  // The compatibility renderer's opaque seam outline is intended for skin
  // and broad surfaces. At mobile scale it would make these real 1 mm
  // fibres several times thicker and unnecessarily obscure the far court.
  net.userData.softwareSeamStroke = false;
  net.receiveShadow = true;
  group.add(net);
}
// Matte coated playing surface. A small deterministic periodic grain tile
// gives the close camera real normal/roughness response without changing
// tabletop colour, markings, geometry or the shared contact physics.
function tablePaintMaps() {
  const size = 128, tileMetres = 0.128, reliefMetres = 0.000085;
  let seed = 71921;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const field = (n: number) => Float32Array.from({ length: n * n }, random);
  const coarse = field(16), medium = field(32), fine = field(size);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const periodic = (values: Float32Array, n: number, x: number, y: number) => {
    const u = x * n / size, v = y * n / size;
    const i = Math.floor(u), j = Math.floor(v);
    const a = smooth(u - i), b = smooth(v - j);
    const at = (ix: number, iy: number) => values[(iy % n) * n + ix % n];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) +
      (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    height[i] = 0.18 * periodic(coarse, 16, x, y) +
      0.32 * periodic(medium, 32, x, y) + 0.50 * fine[i];
  }
  const normalPixels = new Uint8Array(size * size * 4);
  const roughPixels = new Uint8Array(size * size * 4);
  // Wrapped central differences are continuous across the periodic tile.
  // The 1 mm texel and 85 μm relief bound the slope to a matte paint grain.
  const at = (x: number, y: number) => height[(y & (size - 1)) * size + (x & (size - 1))];
  const encode = (v: number) => Math.round(127.5 + v * 127.5);
  const slopeScale = reliefMetres * size / (2 * tileMetres);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, j = i * 4;
    const dx = -(at(x + 1, y) - at(x - 1, y)) * slopeScale;
    const dy = -(at(x, y + 1) - at(x, y - 1)) * slopeScale;
    const length = Math.hypot(dx, dy, 1);
    normalPixels[j] = encode(dx / length); normalPixels[j + 1] = encode(dy / length);
    normalPixels[j + 2] = encode(1 / length); normalPixels[j + 3] = 255;
    const rough = Math.round(241 + 14 * height[i]);
    roughPixels[j] = roughPixels[j + 1] = roughPixels[j + 2] = rough;
    roughPixels[j + 3] = 255;
  }
  const texture = (data: Uint8Array, name: string) => {
    const map = new THREE.DataTexture(data, size, size);
    map.name = name;
    map.colorSpace = THREE.NoColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2 * HALF_WIDTH / tileMetres, 2 * HALF_LENGTH / tileMetres);
    map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true; map.anisotropy = 4; map.needsUpdate = true;
    return map;
  };
  return { normalMap: texture(normalPixels, 'Competition table paint grain normal'),
    roughnessMap: texture(roughPixels, 'Competition table paint grain roughness') };
}

export function buildCompetitionTable(filteredWeave = false) {
  const group = new THREE.Group();
  group.name = 'Competition table assembly';
  const surface = new THREE.MeshStandardMaterial({
    color: '#155473', roughness: 0.97, metalness: 0, ...tablePaintMaps()
  });
  const apron = new THREE.MeshStandardMaterial({
    color: '#13212d', roughness: 0.55, metalness: 0.12
  });
  const alloy = new THREE.MeshStandardMaterial({
    color: '#667886', roughness: 0.44, metalness: 0.55
  });
  const rubber = new THREE.MeshStandardMaterial({
    color: '#192127', roughness: 0.95, metalness: 0
  });
  const marking = new THREE.MeshStandardMaterial({
    color: '#eceeea', roughness: 0.98, metalness: 0
  });
  const binding = new THREE.MeshStandardMaterial({
    color: '#f3f0e5', roughness: 0.93, metalness: 0
  });
  const box = (name: string, w: number, h: number, d: number,
    x: number, y: number, z: number, mat: THREE.MeshStandardMaterial, shadow = true) => {
    const bevel = name === 'Powder-coated table leg' ? 0.0025
      : name === 'Rubber levelling foot' ? 0.004
      : name === 'Cross brace' ? 0.0018
      : name === 'Net post' ? 0.0015
      : name === 'Net clamp arm' ? 0.0015
      : name === 'Net clamp rubber pad' ? 0.0007
      : name === 'Net clamp upper jaw' ? 0.0009
      : name === 'Net top binding' ? 0.0007
      : 0;
    const geometry = bevel ? hardwareBox(w, h, d, bevel) : new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.renderOrder = y > TABLE_HEIGHT ? 0 : y > 0.72 ? -2 : y > 0.6 ? -4 : -5;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const paint = (name: string, w: number, d: number, x: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), marking);
    mesh.name = name;
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, TABLE_HEIGHT + 0.00025, z);
    mesh.receiveShadow = true;
    mesh.renderOrder = -1;
    group.add(mesh);
  };
  box('Matte playing bed', 2 * HALF_WIDTH, BOARD_THICKNESS, 2 * HALF_LENGTH,
    0, TABLE_HEIGHT - BOARD_THICKNESS / 2, 0, surface);
  box('Inset structural apron', 2 * HALF_WIDTH - 0.026, APRON_HEIGHT, 2 * HALF_LENGTH - 0.03,
    0, TABLE_HEIGHT - BOARD_THICKNESS - APRON_HEIGHT / 2, 0, apron);
  for (const sign of [-1, 1]) {
    paint('20 mm sideline', LINE_WIDTH, 2 * HALF_LENGTH, sign * (HALF_WIDTH - LINE_WIDTH / 2), 0);
    paint('20 mm end line', 2 * (HALF_WIDTH - LINE_WIDTH), LINE_WIDTH, 0, sign * (HALF_LENGTH - LINE_WIDTH / 2));
    for (const x of [-0.57, 0.57]) {
      box('Powder-coated table leg', 0.057, LEG_HEIGHT, 0.059, x, FOOT_HEIGHT + LEG_HEIGHT / 2, sign * 0.93, apron);
      box('Rubber levelling foot', 0.091, FOOT_HEIGHT, 0.083, x, FOOT_HEIGHT / 2, sign * 0.93, rubber);
    }
    box('Cross brace', 1.16, 0.036, 0.042, 0, 0.25, sign * 0.93, alloy);
    box('Net post', POST_WIDTH, NET_HEIGHT + 0.043, 0.026,
      sign * (POST_OUTSIDE - POST_WIDTH / 2), (NET_TOP + TABLE_HEIGHT - 0.043) / 2, 0, alloy);
    const clampEnd = HALF_WIDTH - 0.033;
    box('Net clamp arm', POST_OUTSIDE - clampEnd, 0.018, 0.049,
      sign * (POST_OUTSIDE + clampEnd) / 2, TABLE_HEIGHT - 0.041, 0, alloy);
    box('Net clamp rubber pad', 0.045, 0.004, 0.042,
      sign * (HALF_WIDTH - 0.014), TABLE_HEIGHT + 0.002, 0, rubber, false);
    box('Net clamp upper jaw', 0.045, 0.006, 0.042,
      sign * (HALF_WIDTH - 0.014), TABLE_HEIGHT + 0.007, 0, alloy);
    const screw = new THREE.Mesh(clampKnobGeometry(), rubber);
    screw.name = 'Clamp adjustment knob';
    screw.position.set(sign * (HALF_WIDTH - 0.012), TABLE_HEIGHT - 0.064, 0);
    screw.castShadow = true;
    group.add(screw);
  }
  paint('3 mm doubles centre line', CENTRE_WIDTH, 2 * (HALF_LENGTH - LINE_WIDTH), 0, 0);
  const edge = POST_OUTSIDE - POST_WIDTH;
  if(filteredWeave) addFilteredWeave(group, -edge, edge);
  else addWeave(group, -edge, edge);
  box('Net top binding', 2 * edge, NET_TAPE, 0.004,
    0, NET_TOP - NET_TAPE / 2, 0, binding, false);
  box('Net bottom binding', 2 * edge, 0.003, 0.003,
    0, TABLE_HEIGHT + 0.0027, 0, rubber, false);
  return group;
}
