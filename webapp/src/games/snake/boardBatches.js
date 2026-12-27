import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Each rounded BoxGeometry tread has separate vertices per face. Its three
// finishes share all parameters across the spiral except tint and highlight.
const FINISH_FACES = [[0, 1, 4, 5], [2], [3]];

export function batchSnakeTreads(parent, tileMeshes, owned) {
  const tiles = [...tileMeshes.values()];
  const geometry = mergeGeometries(tiles.map(tile => {
    tile.updateMatrix();
    return tile.geometry.clone().applyMatrix4(tile.matrix);
  }));
  const colors = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
  geometry.setAttribute('color', colors);
  const indices = geometry.index.array;
  const ordered = new indices.constructor(indices.length);
  const spans = [];
  let offset = 0;
  const materials = FINISH_FACES.map((faces, finish) => {
    const material = tiles[0].material[faces[0]].clone();
    material.vertexColors = true;
    material.color.set(0xffffff);
    let base = 0;
    for (const tile of tiles) {
      const start = offset;
      for (const face of faces) {
        const group = tile.geometry.groups[face];
        const tint = tile.material[group.materialIndex].color;
        for (let i = 0; i < group.count; i++) {
          const index = indices[base + group.start + i];
          ordered[offset++] = index;
          colors.setXYZ(index, tint.r, tint.g, tint.b);
        }
      }
      spans.push({ tile, finish, start, count: offset - start });
      base += tile.geometry.index.count;
    }
    return material;
  });
  indices.set(ordered);
  const batch = new THREE.Mesh(geometry, materials);
  batch.name = 'Snake ceramic treads';
  batch.castShadow = batch.receiveShadow = true;
  parent.add(batch);
  owned.push(batch, ...tiles);

  // The original meshes stay in place as exact raycast targets. Show an
  // individual tread only while it emits a glow; omit its faces from the
  // batch so there is never a second surface or any depth fighting.
  function regroup() {
    geometry.clearGroups();
    let run;
    for (const { tile, finish, start, count } of spans) {
      if (tile.visible) {
        run = undefined;
      } else if (run?.materialIndex === finish) {
        run.count += count;
      } else {
        geometry.addGroup(start, count, finish);
        run = geometry.groups[geometry.groups.length - 1];
      }
    }
  }

  for (const tile of tiles) tile.visible = false;
  regroup();
  // Only called after a turn, trail or preview changes. No vertex uploads.
  return function syncTreadHighlights() {
    for (const material of materials) material.emissive.set(0);
    for (const tile of tiles) {
      const { r, g, b } = tile.userData.topMaterial.emissive;
      tile.visible = r !== 0 || g !== 0 || b !== 0;
    }
    regroup();
  };
}

// Only for opaque, fixed parts with a shared material and individually
// owned geometry. Transparent links in the classic spiral must still sort.
export function batchSnakeParts(parent, material) {
  const parts = parent.children.filter(child => child.material === material);
  if (parts.length < 2 || material.transparent) return parts;
  const geometry = mergeGeometries(parts.map(part => {
    part.updateMatrix();
    return part.geometry.applyMatrix4(part.matrix);
  }));
  const batch = new THREE.Mesh(geometry, material);
  batch.renderOrder = parts[0].renderOrder;
  batch.castShadow = parts[0].castShadow;
  batch.receiveShadow = parts[0].receiveShadow;
  for (const part of parts) {
    parent.remove(part);
    part.geometry.dispose();
  }
  parent.add(batch);
  return [batch];
}
