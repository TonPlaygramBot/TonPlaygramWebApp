import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// A festival light stick with five star-shaped LEDs repeated around all sides.
// The star faces share a texture and change tint on each skyline beat.
function lens() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const halo = c.createRadialGradient(64, 64, 12, 64, 64, 64);
  halo.addColorStop(0, '#fffffff0');
  halo.addColorStop(.5, '#ffffff7c');
  halo.addColorStop(1, '#ffffff00');
  c.fillStyle = halo;
  c.fillRect(0, 0, 128, 128);
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 22 : 49;
    c.lineTo(64 + r * Math.sin(i * Math.PI / 5), 67 - r * Math.cos(i * Math.PI / 5));
  }
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = 5;
  c.strokeStyle = c.fillStyle = '#ffffff';
  c.stroke();
  c.fill();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function createFestivalSign() {
  const group = new THREE.Group();
  group.name = 'Tirana 27 · festival lights';
  const frame: THREE.BufferGeometry[] = [];
  function band(width: number, length: number, z: number, color: number) {
    const geo = new RoundedBoxGeometry(width, width, length, 2, Math.min(.028, length * .32)).translate(0, 0, z);
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    frame.push(geo);
  }
  band(.051, .54, .162, 0x451221);
  for (let i = 0; i < 14; i++) band(.055, .012, -.096 + .038 * i, i % 4 ? 0xa21124 : 0xffbd4a);
  band(.098, .618, .723, 0xba071e);
  for (const z of [.41, .429, 1, 1.019]) band(.1, .013, z, 0xffc552);
  const shell = mergeGeometries(frame)!;
  for (const piece of frame) piece.dispose();
  group.add(new THREE.Mesh(shell, new THREE.MeshPhongMaterial({
    vertexColors: true, shininess: 57, specular: 0x994542
  })));

  const lamps: THREE.BufferGeometry[] = [], stripes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2;
    for (let n = 0; n < 5; n++) {
      lamps.push(new THREE.PlaneGeometry(.092, .092).rotateY(Math.PI / 2)
        .translate(.05, 0, .49 + .115 * n).rotateZ(angle));
    }
    stripes.push(new THREE.BoxGeometry(.008, .008, .543).toNonIndexed().translate(.04, .04, .714).rotateZ(angle));
  }
  stripes.push(new RoundedBoxGeometry(.096, .096, .046, 2, .015).translate(0, 0, 1.04));
  const edge = new THREE.MeshBasicMaterial({color: 0xff3920, toneMapped: false});
  group.add(new THREE.Mesh(mergeGeometries(stripes)!, edge));
  const glass = mergeGeometries(lamps)!;
  for (const piece of [...stripes, ...lamps]) piece.dispose();
  const colors = new THREE.BufferAttribute(new Float32Array(glass.attributes.position.count * 3), 3);
  glass.setAttribute('color', colors.setUsage(THREE.DynamicDrawUsage));
  group.add(new THREE.Mesh(glass, new THREE.MeshBasicMaterial({
    map: lens(), toneMapped: false, transparent: true, depthWrite: false, vertexColors: true
  })));

  const red = new THREE.Color(0xff3522), gold = new THREE.Color(0xffcb52);
  const white = new THREE.Color(0xfffee1), tint = new THREE.Color();
  function update(lit: number, glow: number, reduced: boolean) {
    const pulse = reduced ? 0 : glow;
    edge.color.copy(red).lerp(gold, pulse * .75);
    for (let i = 0; i < lamps.length; i++) {
      const n = i % 5;
      tint.copy(n < lit ? gold : red);
      if (n < lit) tint.lerp(white, pulse * (n + 1 === lit ? 1 : .26));
      for (let j = 0; j < 4; j++) colors.setXYZ(i * 4 + j, tint.r, tint.g, tint.b);
    }
    colors.needsUpdate = true;
  }
  update(0, 0, false);
  return { group, update };
}
