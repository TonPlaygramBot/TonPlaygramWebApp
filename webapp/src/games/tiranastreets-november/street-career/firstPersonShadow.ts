import * as T from 'three';
import { headBoneIndices } from './humanoidRig.mjs';

/** Rig-specific head masking, without scaling bones or hiding an entire skin.
 * One body + one skeleton supplies BOTH legs and arms. Original full geometry
 * draws only into the shadow map, so there are no doubled arms or body shadows. */
export function maskHead(root: T.Object3D) {
  const restore: (() => void)[] = [];
  root.traverse(mesh => {
    if (!(mesh instanceof T.SkinnedMesh) || !mesh.visible) return;
    const source: T.BufferGeometry = mesh.geometry;
    const skinIndex = source.getAttribute('skinIndex'), weight = source.getAttribute('skinWeight');
    if (!skinIndex || !weight) return;
    const headBones = headBoneIndices(mesh.skeleton);
    const hidden = new Uint8Array(skinIndex.count);
    for (let i = 0; i < hidden.length; i++) {
      let total = 0;
      for (let j = 0; j < 4; j++)
        if (headBones.has(skinIndex.getComponent(i, j)))
          total += weight.getComponent(i, j);
      hidden[i] = Number(total > 0.3);
    }

    // Three checks the same camera layers for shadows and colour. A second
    // colourWrite=false skin still runs the entire skinning shader on mobile.
    // Partition an actor-private index once instead. Each group starts with
    // its visible triangles (in authored order), followed by the head cut.
    const geometry = source.clone();
    const sourceIndex = source.getIndex(), count = sourceIndex?.count ?? hidden.length;
    if (!sourceIndex) geometry.setIndex(count > 65535
      ? new T.Uint32BufferAttribute(new Uint32Array(count), 1)
      : new T.Uint16BufferAttribute(new Uint16Array(count), 1));
    const index = geometry.getIndex()!;
    const { start, count: limit } = source.drawRange;
    const end = Math.min(count, start + limit);
    const grouped = Array.isArray(mesh.material);
    if (grouped && !geometry.groups.length) geometry.addGroup(0, count, 0);
    const ranges = (grouped ? geometry.groups : [geometry.drawRange]).map(range => {
      const first = Math.max(start, range.start);
      const last = Math.min(end, range.start + range.count);
      let front = first, rear = last;
      for (let i = first; i + 2 < last; i += 3) {
        const a = sourceIndex ? sourceIndex.getX(i) : i;
        const b = sourceIndex ? sourceIndex.getX(i + 1) : i + 1;
        const c = sourceIndex ? sourceIndex.getX(i + 2) : i + 2;
        const cut = hidden[a] || hidden[b] || hidden[c];
        const dest = cut ? (rear -= 3) : front;
        if (!cut) front += 3;
        index.setX(dest, a).setX(dest + 1, b).setX(dest + 2, c);
      }
      range.start = first;
      range.count = front - first;
      return {range, visible: range.count, full: Math.max(0, last - first)};
    });
    const { castShadow, frustumCulled, onBeforeShadow, onAfterShadow } = mesh;
    mesh.geometry = geometry;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.onBeforeShadow = (...args) => {
      onBeforeShadow.apply(mesh, args);
      for (const {range, full} of ranges) range.count = full;
    };
    mesh.onAfterShadow = (...args) => {
      for (const {range, visible} of ranges) range.count = visible;
      onAfterShadow.apply(mesh, args);
    };
    restore.push(() => {
      mesh.geometry = source;
      mesh.castShadow = castShadow;
      mesh.frustumCulled = frustumCulled;
      mesh.onBeforeShadow = onBeforeShadow;
      mesh.onAfterShadow = onAfterShadow;
      geometry.dispose();
    });
  });
  return () => { for (const release of restore) release(); };
}
