import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// A small, irregular faceted study for devices missing the local scan.
function facetedStone() {
  const geometry = new THREE.IcosahedronGeometry(1, 5);
  const positions = geometry.getAttribute('position');
  const colors = new THREE.BufferAttribute(new Float32Array(positions.count * 3), 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    const { x, y, z } = point.fromBufferAttribute(positions, i);
    const ridge = Math.sin(5 * x + 3 * z) * Math.cos(4 * y - z);
    const grain = Math.sin(39 * x - 13 * y + 5 * z);
    const r = 1 + .09 * ridge + .025 * grain;
    positions.setXYZ(i, x * r + .13 * y, Math.max(-.76, Math.min(y * r, .83 - .2 * x)), z * r);
    const tone = .28 + .06 * y + .04 * ridge + .023 * grain;
    colors.setXYZ(i, tone, tone * .90, tone * .78);
  }
  geometry.setAttribute('color', colors);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94 }));
}

/** Preserve the scanned proportions. The origin is the bottom of the stone. */
export async function createStoneArt(): Promise<THREE.Group> {
  const exhibit = new THREE.Group();
  const model = new THREE.Group();
  try {
    // Poly Haven Moon Rock 02 (CC0), with its surface maps embedded for offline use.
    const scan = await new GLTFLoader().loadAsync('/assets/tirana-streets/revolucion/mineral.glb');
    scan.scene.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = node.receiveShadow = true;
      if (node.material.normalScale) node.material.normalScale.setScalar(1.24);
      if (node.material.map) node.material.map.anisotropy = 4;
    });
    scan.scene.rotation.y = Math.PI; // Present the weathered seam toward +Z.
    model.add(scan.scene);
  } catch {
    model.add(facetedStone());
  }
  const bounds = new THREE.Box3().setFromObject(model, true);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  model.scale.setScalar(.175 / Math.max(size.x, size.z));
  model.position.set(-center.x, -bounds.min.y, -center.z).multiply(model.scale);
  exhibit.add(model);
  return exhibit;
}

export type PlinthSurface = 'plastic' | 'metal';
export const plinthHeight = .046;

// The top and four sides share one atlas. A thin strip below the inscription
// wraps the sides so the lettering and contact shadow stay on the top.
function plinthMap(metal: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!;
  const finish = c.createLinearGradient(0, 0, 512, 66);
  const colors = metal ? ['#89929d', '#e5e9e9', '#8e9cae', '#d1d9e0', '#8d969d']
    : ['#07627b', '#1283a2', '#116f91', '#087595', '#065d7a'];
  colors.forEach((color, i) => finish.addColorStop(i / 4, color));
  c.fillStyle = finish;
  c.fillRect(0, 0, 512, 512);
  let seed = 621;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 3800; i++) {
    c.fillStyle = i % 2 ? '#ffffff1a' : '#0728411f';
    const length = metal ? 8 + random() * 115 : 1.2;
    c.fillRect(random() * 586 - 65, random() * 512, length, .8);
  }
  const shadow = c.createRadialGradient(257, 202, 64, 255, 193, 163);
  shadow.addColorStop(0, '#141419cd');
  shadow.addColorStop(.46, '#14141963');
  shadow.addColorStop(1, '#14141900');
  c.fillStyle = shadow;
  c.fillRect(0, 0, 512, 390);
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(27, 27, 458, 339, metal ? 6 : 17);
  c.strokeStyle = metal ? '#39405566' : '#c3edff6b';
  c.stroke();
  if (metal) {
    for (const x of [46, 466]) for (const y of [46, 347]) {
      const screw = c.createRadialGradient(x - 2, y - 4, 1, x, y, 10);
      screw.addColorStop(0, '#ffffff');
      screw.addColorStop(.72, '#a5b0bb');
      screw.addColorStop(.89, '#3e4754');
      screw.addColorStop(1, '#e0e5ee');
      c.fillStyle = screw;
      c.beginPath();
      c.arc(x, y, 10, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#414656';
      c.fillRect(x - 5, y - 1, 10, 2);
    }
  }
  c.font = '900 26px sans-serif';
  c.textAlign = 'center';
  c.fillStyle = metal ? '#19232f' : '#ddfaff';
  c.fillText('G U R I   /   2 7', 256, 351);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function createPlinth(surface: PlinthSurface) {
  const metal = surface === 'metal';
  const base = new THREE.Group();
  base.name = 'Guri 27 · ' + surface;
  const foot = new THREE.Mesh(
    new RoundedBoxGeometry(.297, .016, .227, 2, .005),
    new THREE.MeshStandardMaterial({ color: metal ? 0x292d35 : 0x063346, roughness: .74 })
  );
  foot.position.y = .008;
  const shell = new RoundedBoxGeometry(.31, .03, .24, 3, metal ? .003 : .014);
  const uv = shell.getAttribute('uv');
  // RoundedBoxGeometry keeps separate vertices at the six face boundaries.
  for (let i = 0; i < uv.count; i++) {
    const top = Math.floor(6 * i / uv.count) === 2;
    uv.setY(i, top ? .23 + uv.getY(i) * .77 : .014 + uv.getY(i) * .19);
  }
  const cap = new THREE.Mesh(shell, new THREE.MeshStandardMaterial({
    map: plinthMap(metal), roughness: metal ? .41 : .28, metalness: metal ? .49 : 0
  }));
  cap.position.y = plinthHeight - .015;
  cap.receiveShadow = true;
  base.add(foot, cap);
  return base;
}
