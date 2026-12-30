import * as T from 'three';
import { headBoneIndices, humanoidBones } from './humanoidRig.mjs';

/** Rig-specific head masking, without scaling bones or hiding an entire skin.
 * One body + one skeleton supplies BOTH legs and arms. Original full geometry
 * draws only into the shadow map, so there are no doubled arms or body shadows. */
export function maskHead(root: T.Object3D) {
  const restore: (() => void)[] = [];
  // A fitted cap or glasses are rigid bone children, outside the weighted
  // skin mask below. Restore them on the same camera switch as the head.
  if(root.userData.careerCharacter){
    const head=humanoidBones(root).get('head');
    head?.traverse(node=>{
      if(node instanceof T.Mesh && !(node instanceof T.SkinnedMesh) && node.visible){
        node.visible=false;
        restore.push(()=>{node.visible=true;});
      }
    });
  }
  root.traverse(mesh => {
    if (!(mesh instanceof T.SkinnedMesh) || !mesh.visible) return;
    const source: T.BufferGeometry = mesh.geometry;
    const skinIndex = source.getAttribute('skinIndex'), weight = source.getAttribute('skinWeight');
    if (!skinIndex || !weight) return;
    const headBones = headBoneIndices(mesh.skeleton);
    const hidden = new Uint8Array(skinIndex.count);
    let masked = 0;
    // The Career GLB uses four unsigned byte joints and normalised byte
    // weights. Sum in integer space (the same > 0.3 cutoff is > 76.5/255).
    // Other rigs, including interleaved and float attributes, keep Three's
    // component conversion.
    if (skinIndex instanceof T.BufferAttribute && weight instanceof T.BufferAttribute &&
        skinIndex.itemSize === 4 && weight.itemSize === 4 &&
        !skinIndex.normalized && weight.normalized &&
        skinIndex.array instanceof Uint8Array && weight.array instanceof Uint8Array) {
      const heads = new Uint8Array(256), joints = skinIndex.array, weights = weight.array;
      for (const bone of headBones) heads[bone] = 1;
      for (let i = 0, k = 0; i < hidden.length; i++, k += 4) {
        const sum = heads[joints[k]] * weights[k] + heads[joints[k+1]] * weights[k+1] +
          heads[joints[k+2]] * weights[k+2] + heads[joints[k+3]] * weights[k+3];
        if (sum >= 77) { hidden[i] = 1; masked++; }
      }
    } else {
      for (let i = 0; i < hidden.length; i++) {
        let total = 0;
        for (let j = 0; j < 4; j++)
          if (headBones.has(skinIndex.getComponent(i, j)))
            total += weight.getComponent(i, j);
        if (total > 0.3) { hidden[i] = 1; masked++; }
      }
    }

    const { castShadow, frustumCulled, onBeforeShadow, onAfterShadow } = mesh;
    const grouped = Array.isArray(mesh.material);
    // The separate hands have no head influence. Keep their original
    // geometry and callbacks but still protect the raised pose from culling.
    if (!masked && (!grouped || source.groups.length)) {
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      restore.push(() => {
        mesh.castShadow = castShadow;
        mesh.frustumCulled = frustumCulled;
      });
      return;
    }

    // Three checks the same camera layers for shadows and colour. A second
    // colourWrite=false skin still runs the entire skinning shader on mobile.
    // Partition an actor-private index once instead. Each group starts with
    // its visible triangles (in authored order), followed by the head cut.
    // Only draw ranges, groups and the reordered index are private. The
    // unchanged vertex streams can use the same GPU buffers as third person.
    const geometry = new T.BufferGeometry();
    geometry.name = source.name;
    // Keep the verified articulation marker while the temporary head mask
    // only reorders indices. Otherwise a rig bound in first-person would
    // lose its oral visibility and bounded phoneme profile after camera switch.
    if(source.userData.turiOralSlit==='c99d2b79-oral-v1')geometry.userData.turiOralSlit=source.userData.turiOralSlit;
    geometry.attributes = { ...source.attributes };
    geometry.morphAttributes = { ...source.morphAttributes };
    geometry.morphTargetsRelative = source.morphTargetsRelative;
    geometry.groups = source.groups.map(group => ({ ...group }));
    geometry.setDrawRange(source.drawRange.start, source.drawRange.count);
    const sourceIndex = source.getIndex(), count = sourceIndex?.count ?? hidden.length;
    if (sourceIndex) geometry.setIndex(sourceIndex.clone());
    else geometry.setIndex(count > 65535
      ? new T.Uint32BufferAttribute(new Uint32Array(count), 1)
      : new T.Uint16BufferAttribute(new Uint16Array(count), 1));
    const index = geometry.getIndex()!;
    const { start, count: limit } = source.drawRange;
    const end = Math.min(count, start + limit);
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
      // WebGLGeometries.dispose deletes every attached attribute, including
      // shared ones. Leave the original owner in charge of the vertex data.
      geometry.attributes = {};
      geometry.morphAttributes = {};
      geometry.dispose();
    });
  });
  return () => { for (const release of restore) release(); };
}
