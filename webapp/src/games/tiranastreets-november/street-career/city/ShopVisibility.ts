import { Box3, DynamicDrawUsage, Frustum, InstancedMesh, Matrix4, Sphere } from 'three';
import type { PerspectiveCamera, Plane } from 'three';

// Neighbouring fixtures tend to be authored together (shelves, trays,
// seats). Group consecutive slots so neither fixtures nor transparent
// contacts need reordering. One extra packed box per 12 instances.
const blockSize = 12;
type Corner = { plane: Plane; x: number; y: number; z: number };

function outside({ plane, x, y, z }: Corner, bounds: Float32Array, offset: number) {
  const n = plane.normal;
  return n.x * bounds[offset + x] + n.y * bounds[offset + y] + n.z * bounds[offset + z] + plane.constant < 0;
}

// Room fixtures never move. Keep their original transforms for returning to
// the counter after looking away. Do not touch visitors, wash jets or panels.
function prepare(mesh: InstancedMesh) {
  const matrix = mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const colour = mesh.instanceColor!.setUsage(DynamicDrawUsage);
  const transforms = new Float32Array(matrix.array);
  const colours = new Float32Array(colour.array);
  const ids = new Uint32Array(mesh.count);
  const bounds = new Float32Array(mesh.count * 6);
  const blocks = new Float32Array(Math.ceil(mesh.count / blockSize) * 6);
  const block = new Box3();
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
    block.union(box);
    if ((i + 1) % blockSize === 0 || i === ids.length - 1) {
      all.union(block);
      const offset = Math.floor(i / blockSize) * 6;
      block.min.toArray(blocks, offset);
      block.max.toArray(blocks, offset + 3);
      block.makeEmpty();
    }
  }
  // Never let Three infer a persistent sphere from a partial first view.
  mesh.boundingSphere = all.getBoundingSphere(new Sphere());
  return { mesh, matrix, colour, transforms, colours, ids, bounds, blocks };
}

export class ShopVisibility {
  private readonly batches: ReturnType<typeof prepare>[] = [];
  private readonly frustum = new Frustum();
  private readonly view = new Matrix4();
  private readonly previous = new Matrix4();
  private readonly clip: Corner[] = [];
  private readonly corners = this.frustum.planes.map((plane) => ({
    far: { plane, x: 0, y: 1, z: 2 },
    near: { plane, x: 3, y: 4, z: 5 }
  }));

  add(mesh: InstancedMesh) {
    if (mesh.count >= 8) this.batches.push(prepare(mesh));
  }

  update(camera: PerspectiveCamera) {
    camera.updateMatrixWorld();
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.previous.equals(this.view)) return;
    this.previous.copy(this.view);
    this.frustum.setFromProjectionMatrix(this.view);
    // Three's intersectsBox tests the corner farthest along the plane
    // normal. Its packed offsets are the same for every box in this view.
    const { corners, clip } = this;
    for (const { far, near } of corners) {
      const n = far.plane.normal;
      far.x = n.x > 0 ? 3 : 0;
      far.y = n.y > 0 ? 4 : 1;
      far.z = n.z > 0 ? 5 : 2;
      near.x = n.x > 0 ? 0 : 3;
      near.y = n.y > 0 ? 1 : 4;
      near.z = n.z > 0 ? 2 : 5;
    }
    for (const { mesh, matrix, colour, transforms, colours, ids, bounds, blocks } of this.batches) {
      let count = 0,
        first = ids.length;
      groups: for (let b = 0, offset = 0; b < ids.length; b += blockSize, offset += 6) {
        // Reject fully hidden blocks. Within a surviving block only planes
        // crossing that block can reject any individual fixture.
        let tests = 0;
        for (let p = 0; p < 6; ++p) {
          const { far, near } = corners[p];
          if (outside(far, blocks, offset)) continue groups;
          if (outside(near, blocks, offset)) clip[tests++] = far;
        }
        const limit = Math.min(ids.length, b + blockSize);
        fixtures: for (let i = b; i < limit; i++) {
          for (let c = 0; c < tests; ++c) {
            if (outside(clip[c], bounds, i * 6)) continue fixtures;
          }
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
