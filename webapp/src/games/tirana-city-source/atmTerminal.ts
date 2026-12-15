import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Patch = readonly [x: number, y: number, w: number, h: number];
const header: Patch = [4, 4, 504, 104];
const screen: Patch = [4, 116, 504, 288];
const white: Patch = [488, 428, 0, 0];
const dark: Patch = [488, 488, 0, 0];
const led: Patch = [420, 428, 0, 0];

// A local illustration, shared by the entire city. The last strip also holds
// the keypad legends and constant swatches for untextured and unlit surfaces.
function paint(ctx: CanvasRenderingContext2D) {
  function rect(color: string, x: number, y: number, w: number, h: number) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function text(s: string, x: number, y: number, size: number, color = '#fff') {
    ctx.font = 'bold ' + size + 'px Arial';
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }
  ctx.textAlign = 'center';
  rect('#fff', 0, 0, 512, 512);
  rect('#000', 462, 460, 50, 52);
  rect('#49ffac', 390, 412, 60, 38);
  rect('#00645e', 0, 0, 512, 112);
  rect('#0db593', 0, 100, 512, 12);
  text('ATM', 131, 82, 81);
  rect('#6bd7bd', 244, 22, 2, 60);
  text('BANKOMAT', 373, 49, 31);
  text('2 4  /  7', 373, 81, 24, '#90ffdf');

  // Dajti skyline behind the welcome page.
  rect('#092944', 0, 112, 512, 296);
  for (let x = 0; x < 512; x++) {
    const far = 189 + 11 * Math.sin(x / 31) + 9 * Math.sin(x / 18) + 3 * Math.sin(x / 6);
    rect('#135472', x, Math.round(far), 1, 104);
    const near = 206 + 18 * Math.cos(x / 45) + 10 * Math.sin(x / 16);
    rect('#146581', x, Math.round(near), 1, 104);
  }
  rect('#146581', 0, 244, 512, 164);
  text('T I R A N Ë', 256, 162, 23, '#b1e8ec');
  text('Mirë se vini', 256, 275, 54);
  for (const x of [16, 268]) {
    rect('#093c58', x, 315, 228, 68);
    rect('#35c7a4', x === 16 ? x : x + 221, 315, 7, 68);
    text(x === 16 ? 'Shqip' : 'English', x + 114, 360, 32);
  }
  for (let i = 0; i < 12; i++)
    text('123456789•0•'[i], 30 + (i % 6) * 60, i < 6 ? 452 : 501, 42, '#142630');
  text('KARTË', 411, 490, 19, '#304650');
}

export function createAtmBatch() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  // Same canvas and sampler, independent UV channel. At night only the sign,
  // screen and status strip should glow, never the steel casing or keypad.
  const emission = map.clone();
  emission.channel = 1;
  const pieces: T.BufferGeometry[] = [];
  function part(color: number, x: number, y: number, z: number, w: number, h: number, d: number,
                radius = 0, patch: Patch = white, lit = false, tilt = 0) {
    const shape = radius ? new RoundedBoxGeometry(w, h, d, 1, radius)
      : d ? new T.BoxGeometry(w, h, d).toNonIndexed() : new T.PlaneGeometry(w, h).toNonIndexed();
    shape.rotateX(tilt);
    shape.translate(x, y, z);
    const uv = shape.getAttribute('uv');
    const glow = new T.Float32BufferAttribute(new Float32Array(uv.count * 2), 2);
    const colors = new T.Float32BufferAttribute(new Float32Array(uv.count * 3), 3);
    const rgb = new T.Color(color);
    for (let i = 0; i < uv.count; i++) {
      const u = (patch[0] + patch[2] * uv.getX(i)) / 512;
      const v = 1 - (patch[1] + patch[3] * (1 - uv.getY(i))) / 512;
      uv.setXY(i, u, v);
      glow.setXY(i, lit ? u : dark[0] / 512, lit ? v : 1 - dark[1] / 512);
      colors.setXYZ(i, rgb.r, rgb.g, rgb.b);
    }
    shape.setAttribute('uv1', glow);
    shape.setAttribute('color', colors);
    pieces.push(shape);
  }
  const steel = 0xb9c6cd, edge = 0x41525d, rubber = 0x13242d, silver = 0xdfebf0;
  part(edge, 0, 1.29, .074, .82, 1.65, .142, .029);
  part(steel, 0, 1.29, .134, .784, 1.6, .072, .024);
  part(rubber, 0, 1.943, .171, .724, .185, .027, .011);
  part(0xffffff, 0, 1.943, .185, .698, .15, 0, 0, header, true);
  part(rubber, 0, 1.54, .17, .722, .55, .042, .018);
  part(edge, 0, 1.54, .192, .546, .352, .008);
  part(0xffffff, 0, 1.54, .197, .502, .287, 0, 0, screen, true);
  part(edge, 0, 1.811, .192, .732, .036, .087, .015);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      part(steel, side * .313, 1.447 + .063 * i, .191, .049, .032, .022);
    }
  }

  // Inset, tilted keypad. Both the keys and legends use the same local frame.
  const tilt = -.22;
  function onPad(x: number, y: number, z: number, w: number, h: number, d: number, color: number, patch?: Patch) {
    part(color, x - .17, 1.07 + y * Math.cos(tilt) - z * Math.sin(tilt),
      .187 + y * Math.sin(tilt) + z * Math.cos(tilt), w, h, d, 0, patch, false, tilt);
  }
  part(edge, -.17, 1.072, .16, .31, .264, .035);
  onPad(0, 0, 0, .294, .232, .02, rubber);
  for (let i = 0; i < 12; i++) {
    const x = -.099 + .062 * (i % 3), y = .078 - .052 * Math.floor(i / 3);
    onPad(x, y, .013, .051, .04, .013, silver);
    onPad(x, y, .02, .043, .035, 0, silver, [i % 6 * 60, i < 6 ? 410 : 459, 60, 49]);
  }
  [0xc34f45, 0xecaf33, steel, 0x31ac86].forEach((color, i) =>
    onPad(.094, .078 - .052 * i, .013, .068, .04, .013, color));
  part(0xffffff, .177, 1.19, .171, .126, .053, 0, 0, [368, 460, 86, 36]);
  part(rubber, .177, 1.12, .186, .216, .081, .052, .018);
  part(0xffffff, .177, 1.128, .213, .165, .01, 0, 0, led, true);
  part(edge, .177, 1.103, .214, .186, .012, .024);
  for (let i = 0; i < 6; i++) part(edge, .177, 1.042 - i * .016, .17, .112, .006, .003);
  part(edge, 0, .811, .177, .547, .121, .037, .015);
  part(rubber, 0, .811, .196, .454, .057, .01);
  part(steel, 0, .764, .205, .526, .023, .055);
  part(edge, 0, .669, .17, .762, .005, .003);

  const geometry = mergeGeometries(pieces);
  for (const p of pieces) p.dispose();
  const material = new T.MeshStandardMaterial({
    map, vertexColors: true, roughness: .48, metalness: .16,
    emissiveMap: emission, emissive: 0xffffff, emissiveIntensity: .65
  });
  const mesh = new T.InstancedMesh(geometry, material, 8);
  mesh.name = 'Tirana:wall-ATMs';
  mesh.count = 0;
  return mesh;
}
