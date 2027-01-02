import { Box3, DynamicDrawUsage, Frustum, InstancedMesh, Matrix4, Sphere } from 'three';
import type { PerspectiveCamera } from 'three';

// Room fixtures never move. Keep their original transforms for returning to
// the counter after looking away. Do not touch visitors, wash jets or panels.
function prepare(mesh: InstancedMesh) {
  const matrix = mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const colour = mesh.instanceColor!.setUsage(DynamicDrawUsage);
  const transforms = new Float32Array(matrix.array);
  const colours = new Float32Array(colour.array);
  const ids = new Uint32Array(mesh.count);
  const bounds = new Float32Array(mesh.count * 6);
  const all = new Box3(),
    box = new Box3(),
    transform = new Matrix4();
  mesh.geometry.computeBoundingBox();
  for (let i = 0; i < ids.length; i++) {
    ids[i] = i;
    mesh.getMatrixAt(i, transform);
    // Includes rotated, asymmetric fixtures and the offset stone planes.
    box.copy(mesh.geometry.boundingBox!).applyMatrix4(transform).expandByScalar(0.002);
    box.min.toArray(bounds, i * 6);
    box.max.toArray(bounds, i * 6 + 3);
    all.union(box);
  }
  // Never let Three infer a persistent sphere from a partial first view.
  mesh.boundingSphere = all.getBoundingSphere(new Sphere());
  return { mesh, matrix, colour, transforms, colours, ids, bounds };
}

export class ShopVisibility {
  private readonly batches: ReturnType<typeof prepare>[] = [];
  private readonly frustum = new Frustum();
  private readonly view = new Matrix4();
  private readonly previous = new Matrix4();
  private readonly box = new Box3();

  add(mesh: InstancedMesh) {
    if (mesh.count >= 8) this.batches.push(prepare(mesh));
  }

  update(camera: PerspectiveCamera) {
    camera.updateMatrixWorld();
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.previous.equals(this.view)) return;
    this.previous.copy(this.view);
    this.frustum.setFromProjectionMatrix(this.view);
    for (const { mesh, matrix, colour, transforms, colours, ids, bounds } of this.batches) {
      let count = 0,
        first = ids.length;
      for (let i = 0; i < ids.length; i++) {
        this.box.min.fromArray(bounds, i * 6);
        this.box.max.fromArray(bounds, i * 6 + 3);
        if (!this.frustum.intersectsBox(this.box)) continue;
        // Keep original order (including transparent decals) and avoid a
        // buffer upload if only the visible prefix's length changed.
        if (ids[count] !== i) {
          first = Math.min(first, count);
          ids[count] = i;
          for (let j = 0; j < 16; j++) matrix.array[count * 16 + j] = transforms[i * 16 + j];
          for (let j = 0; j < 3; j++) colour.array[count * 3 + j] = colours[i * 3 + j];
        }
        count++;
      }
      mesh.count = count;
      mesh.visible = count > 0;
      if (first < count) {
        for (const attr of [matrix, colour]) {
          // A skipped draw may still have a pending range. Three consumes
          // ranges only when the buffer reaches WebGL.
          let start = first * attr.itemSize, end = count * attr.itemSize;
          for (const range of attr.updateRanges) {
            start = Math.min(start, range.start);
            end = Math.max(end, range.start + range.count);
          }
          attr.clearUpdateRanges();
          attr.addUpdateRange(start, end - start);
          attr.needsUpdate = true;
        }
      }
    }
  }

  // Only queried for animation changes against the last rendered camera.
  intersects(bounds: Box3) {
    return this.frustum.intersectsBox(bounds);
  }

  clear() {
    this.batches.length = 0;
  }
}
