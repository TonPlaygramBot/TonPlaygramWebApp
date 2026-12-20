// The original seated Turi body has no padding on several 2048² UV islands.
// Inset their open borders before the first upload. Skeleton clones share this
// buffer, so adjust it once and retain no per-frame material or mesh copies.
const corrected = new WeakSet();
const inset = 1.5 / 2048;

export function fitTuriHandUVs(root) {
  root.traverse((mesh) => {
    const g = mesh.geometry;
    if (!mesh.isSkinnedMesh || mesh.material?.name !== 'model' || corrected.has(g)) return;
    const { uv, skinIndex } = g.attributes;
    const indices = g.index?.array;
    if (uv?.count !== 46515 || !skinIndex || !indices) return;
    const arm = mesh.skeleton.bones.map((bone) => /(?:left|right)(?:forearm|hand)/i.test(bone.name));
    const shifts = new Float32Array(uv.count * 2);
    const limit = new Float32Array(uv.count).fill(inset);
    // Each triangle contributes the inward normal of its opposite UV edge.
    // At an interior vertex the sum cancels. Disconnected islands have their
    // own winding, including the mirrored fingers.
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      if (!arm[skinIndex.getX(a)] && !arm[skinIndex.getX(b)] && !arm[skinIndex.getX(c)]) continue;
      const abX = uv.getX(b) - uv.getX(a), abY = uv.getY(b) - uv.getY(a);
      const acX = uv.getX(c) - uv.getX(a), acY = uv.getY(c) - uv.getY(a);
      const area = abX * acY - abY * acX;
      const sign = Math.sign(area);
      // Cap travel to a quarter of the shortest altitude. Even sliver
      // triangles on the nail beds must retain their original orientation.
      const longest = Math.sqrt(Math.max(
        abX * abX + abY * abY, acX * acX + acY * acY,
        (acX - abX) ** 2 + (acY - abY) ** 2
      ));
      const cap = longest ? Math.abs(area) / (4 * longest) : 0;
      for (let j = 0; j < 3; j++) {
        const k = indices[i + j];
        if (!arm[skinIndex.getX(k)]) continue;
        const v = indices[i + (j + 1) % 3], w = indices[i + (j + 2) % 3];
        shifts[k * 2] += (uv.getY(w) - uv.getY(v)) * sign;
        shifts[k * 2 + 1] += (uv.getX(v) - uv.getX(w)) * sign;
        limit[k] = Math.min(limit[k], cap);
      }
    }
    for (let i = 0; i < uv.count; i++) {
      const x = shifts[i * 2], y = shifts[i * 2 + 1];
      const length = Math.sqrt(x * x + y * y);
      if (length < 1e-5) continue;
      const scale = limit[i] / length;
      uv.setXY(i, uv.getX(i) + x * scale, uv.getY(i) + y * scale);
    }
    uv.needsUpdate = true;
    corrected.add(g);
  });
}
