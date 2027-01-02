import { BufferAttribute, Group, Mesh, SkinnedMesh, StaticDrawUsage } from 'three';

// DRACOLoader emits 32-bit indices even for very small primitives. Narrow
// the final index (after wheel partitioning), never the position or UV.
// WebGL2 reserves 0xffff for primitive restart, including triangle lists.
export function packRoadIndices(root: Group) {
  root.traverse(node => {
    if (!(node instanceof Mesh)) return;
    const geometry = node.geometry;
    const index = geometry.index;
    if (!index || !(index.array instanceof Uint32Array) || index.itemSize !== 1 ||
        index.normalized || index.usage !== StaticDrawUsage || index.version !== 0 ||
        index.updateRanges.length || geometry.getAttribute('position')?.count > 65535) return;
    const src = index.array;
    for (let i = 0; i < src.length; ++i) if (src[i] >= 65535) return;
    const packed = new BufferAttribute(new Uint16Array(src), 1);
    packed.name = index.name;
    geometry.setIndex(packed);
  });
}

/** Each load owns its ready templates. Two roles can resolve the same GLB
 * concurrently. Only publish after wheel splitting, centering and materials
 * are complete, and keep mutable actor transforms out of this cache. */
export class CareerRoadModels {
  private readonly ready = new Map<string, Group>();

  reuse(url: string) {
    return this.ready.get(url)?.clone(true);
  }

  remember(url: string, prepared: Group) {
    packRoadIndices(prepared);
    // Only rigid GLB leaves are fixed in their parent's space. The wrapper,
    // steering, suspension, rolling pivots and articulated doors still move.
    prepared.traverse(node => {
      if (!(node instanceof Mesh) || node instanceof SkinnedMesh || node.children.length ||
          !node.matrixAutoUpdate || node.morphTargetInfluences || node.userData.rollingWheel ||
          node.name === 'InteriorSteeringCylinder' || /^BodyDoor[LR]Color1$/.test(node.name)) return;
      node.updateMatrix();
      node.matrixAutoUpdate = false;
    });
    this.ready.set(url, prepared);
  }
}
