import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const stars = [176, 344, 512, 680, 848];
const width = 1.304, height = .314;

function artwork(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function marquee(c: CanvasRenderingContext2D) {
  function edge(inset: number, thickness: number, ink: string) {
    c.beginPath();
    c.roundRect(inset, inset, 1024 - 2 * inset, 256 - 2 * inset, Math.max(6, 20 - inset));
    c.strokeStyle = ink;
    c.lineWidth = thickness;
    c.stroke();
  }
  const black = c.createLinearGradient(0, 0, 0, 256);
  black.addColorStop(0, '#140d15');
  black.addColorStop(.42, '#1e1923');
  black.addColorStop(.43, '#0c0a11');
  black.addColorStop(1, '#08070e');
  c.beginPath();
  c.roundRect(1, 1, 1022, 254, 20);
  c.fillStyle = black;
  c.fill();
  edge(6, 12, '#950d26');
  edge(12, 3, '#ff8862');
  edge(18, 3, '#4f1623');

  function bulb(x: number, y: number) {
    const glass = c.createRadialGradient(x - 2, y - 2, 2, x, y, 12);
    glass.addColorStop(0, '#fffde8');
    glass.addColorStop(.47, '#ffcc68');
    glass.addColorStop(.61, '#ef6a2c');
    glass.addColorStop(.68, '#38151d');
    glass.addColorStop(.84, '#110e19');
    glass.addColorStop(1, '#8f5948');
    c.fillStyle = glass;
    c.beginPath();
    c.arc(x, y, 12, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = 0; i <= 28; i++) bulb(36 + i * 34, 221);
  for (let i = 0; i < 4; i++) {
    bulb(36 + i * 31, 39);
    bulb(988 - i * 31, 39);
    for (const gap of [48, 84, 120]) bulb(stars[i] + gap, 39);
  }
  for (const x of [36, 988]) for (let i = 0; i < 4; i++) bulb(x, 75 + i * 36);
  for (const x of stars) {
    c.beginPath();
    c.arc(x, 40, 29, 0, Math.PI * 2);
    c.fillStyle = '#41091a';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = '#c53434';
    c.stroke();
  }

  // Size the actual glyph bounds so the sign survives the small follow view.
  c.font = '900 180px sans-serif';
  c.textAlign = 'center';
  const label = 'TIRANA 27';
  const metrics = c.measureText(label);
  c.translate(512, 191);
  c.scale(875 / metrics.width, 117 / (metrics.actualBoundingBoxAscent || 132));
  c.fillStyle = '#fff8da';
  c.shadowColor = '#ff883a';
  c.shadowBlur = 10;
  c.fillText(label, 0, 0);
}

// A single white lens texture. Vertex tint controls the ten lamps without
// repainting the lettering or uploading new textures on each beat.
function lens(c: CanvasRenderingContext2D) {
  const halo = c.createRadialGradient(64, 64, 15, 64, 64, 64);
  halo.addColorStop(0, '#ffffffc9');
  halo.addColorStop(1, '#ffffff00');
  c.fillStyle = halo;
  c.fillRect(0, 0, 128, 128);
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 24 : 51;
    c.lineTo(64 + r * Math.sin(i * Math.PI / 5), 67 - r * Math.cos(i * Math.PI / 5));
  }
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = 8;
  c.strokeStyle = '#ffefdb';
  c.stroke();
  c.fillStyle = '#ffffff';
  c.fill();
}

export function createFestivalSign() {
  const group = new THREE.Group();
  group.name = 'Tirana 27 · festival marquee';
  const frame: THREE.BufferGeometry[] = [];
  function part(g: THREE.BufferGeometry, color: number) {
    const geo = g.index ? g.toNonIndexed() : g;
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    frame.push(geo);
  }
  part(new RoundedBoxGeometry(1.32, .33, .04, 2, .016), 0xa90723);
  for (const x of [-.36, .36]) {
    const strap = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x - .077, -.16, 0), new THREE.Vector3(x - .071, -.223, 0),
      new THREE.Vector3(x - .052, -.24, 0), new THREE.Vector3(x, -.24, 0),
      new THREE.Vector3(x + .052, -.24, 0), new THREE.Vector3(x + .071, -.223, 0),
      new THREE.Vector3(x + .077, -.16, 0)
    ]);
    part(new THREE.TubeGeometry(strap, 20, .012, 8), 0x351827);
    for (const side of [-1, 1]) {
      part(new RoundedBoxGeometry(.035, .024, .034, 1, .005).translate(x + side * .077, -.171, 0), 0xd69353);
    }
  }
  group.add(new THREE.Mesh(mergeGeometries(frame)!, new THREE.MeshPhongMaterial({
    vertexColors: true, shininess: 57, specular: 0x994542
  })));

  const plates: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [];
  for (const angle of [0, Math.PI]) {
    plates.push(new THREE.PlaneGeometry(width, height).translate(0, 0, .0206).rotateY(angle));
    for (const x of stars) {
      lamps.push(new THREE.PlaneGeometry(.088, .088)
        .translate((x / 1024 - .5) * width, (.5 - 40 / 256) * height, .0216).rotateY(angle));
    }
  }
  group.add(new THREE.Mesh(mergeGeometries(plates)!, new THREE.MeshBasicMaterial({
    map: artwork(1024, 256, marquee), toneMapped: false, alphaTest: .45
  })));
  const glass = mergeGeometries(lamps)!;
  const colors = new THREE.BufferAttribute(new Float32Array(glass.attributes.position.count * 3), 3);
  glass.setAttribute('color', colors.setUsage(THREE.DynamicDrawUsage));
  group.add(new THREE.Mesh(glass, new THREE.MeshBasicMaterial({
    map: artwork(128, 128, lens), toneMapped: false, transparent: true, depthWrite: false, vertexColors: true
  })));

  const red = new THREE.Color(0xe52035), gold = new THREE.Color(0xffbc2c);
  const white = new THREE.Color(0xfffee1), tint = new THREE.Color();
  function update(lit: number, glow: number, reduced: boolean) {
    for (let i = 0; i < lamps.length; i++) {
      const n = i % stars.length;
      tint.copy(n < lit ? gold : red);
      if (n < lit && !reduced) tint.lerp(white, glow * (n + 1 === lit ? 1 : .26));
      for (let j = 0; j < 4; j++) colors.setXYZ(i * 4 + j, tint.r, tint.g, tint.b);
    }
    colors.needsUpdate = true;
  }
  update(0, 0, false);
  return { group, update };
}
