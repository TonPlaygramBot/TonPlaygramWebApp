import * as THREE from 'three';
import type { HumanRig } from './poolRoyalReferenceHuman.ts';

type Patch = {
  mesh: THREE.SkinnedMesh;
  indices: number[];
  points: THREE.Vector3[];
  palmCount: number;
};
type BridgeSkin = {
  patches: Patch[];
  shaft: THREE.Triangle[];
  table: THREE.Triangle[];
};

const skins = new WeakMap<HumanRig, BridgeSkin>();

/** Build topology once, after the seat's skinned meshes have been prepared.
 * Queries are synchronous. Each refreshes the point coordinates it consumes
 * from the current pose before testing the faces, including during pickup. */
export function bridgeSkin(human: HumanRig): BridgeSkin {
  const cached = skins.get(human);
  if (cached) return cached;
  const skin: BridgeSkin = { patches: [], shaft: [], table: [] };
  const bones = new Set([human.bones.leftHand, ...human.leftFingers]);
  human.model!.traverse(object => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    const indices: number[] = [], points: THREE.Vector3[] = [];
    const slots = new Map<number, number>();
    const add = (index: number) => {
      const slot = slots.get(index);
      if (slot !== undefined) return points[slot];
      slots.set(index, points.length);
      indices.push(index);
      const point = new THREE.Vector3();
      points.push(point);
      return point;
    };
    for (let i = 0; i < skinIndex.count; i++) {
      let weight = 0;
      for (let j = 0; j < 4; j++) {
        if (bones.has(mesh.skeleton.bones[skinIndex.getComponent(i, j)])) weight += skinWeight.getComponent(i, j);
      }
      if (weight > .8) add(i);
    }
    const palmCount = indices.length;
    if (!palmCount) return;
    skin.patches.push({ mesh, indices, points, palmCount });
    const index = mesh.geometry.index;
    if (!index) return;
    // Only the fully weighted triangles touch the cue. The table and balls
    // also need the first ring at the wrist. Do not grow that ring recursively.
    const inPalm = (i: number) => (slots.get(i) ?? palmCount) < palmCount;
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      const count = Number(inPalm(a)) + Number(inPalm(b)) + Number(inPalm(c));
      if (!count) continue;
      const triangle = new THREE.Triangle(add(a), add(b), add(c));
      skin.table.push(triangle);
      if (count === 3) skin.shaft.push(triangle);
    }
  });
  skins.set(human, skin);
  return skin;
}

export function updateBridgeSkin(human: HumanRig, includeWrist: boolean) {
  const skin = bridgeSkin(human);
  const bounds = new THREE.Box3();
  human.modelRoot.updateMatrixWorld(true);
  for (const { mesh, indices, points, palmCount } of skin.patches) {
    if (includeWrist && !mesh.geometry.index) continue;
    const count = includeWrist ? indices.length : palmCount;
    for (let i = 0; i < count; i++) {
      const v = mesh.getVertexPosition(indices[i], points[i]).applyMatrix4(mesh.matrixWorld);
      bounds.expandByPoint(v);
    }
  }
  return bounds;
}
