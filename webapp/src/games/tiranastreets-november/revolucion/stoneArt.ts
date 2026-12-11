import * as THREE from 'three';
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

/** Static mineral exhibit. The origin sits on the pavement, centered below the scan. */
export async function createStoneArt(): Promise<THREE.Group> {
  const exhibit = new THREE.Group();
  const model = new THREE.Group();
  try {
    // Poly Haven Moon Rock 02 (CC0), with its surface maps embedded for offline use.
    const scan = await new GLTFLoader().loadAsync('/assets/tirana-streets/revolucion/mineral.glb');
    scan.scene.rotation.y = Math.PI; // Present the weathered seam toward +Z.
    model.add(scan.scene);
  } catch {
    model.add(facetedStone());
  }
  const bounds = new THREE.Box3().setFromObject(model, true);
  const center = bounds.getCenter(new THREE.Vector3());
  model.scale.set(.18, .13, .154).divide(bounds.getSize(new THREE.Vector3()));
  model.position.set(-center.x, -bounds.min.y, -center.z).multiply(model.scale);
  exhibit.add(model);
  return exhibit;
}
