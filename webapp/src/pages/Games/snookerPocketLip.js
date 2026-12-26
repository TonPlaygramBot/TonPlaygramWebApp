// Pot_corner and Pot_middle each combine the leather collar with alpha
// woven netting. Back faces from the inner wall used to blend over the
// rounded top. Split the index buffer at the authored seam in model space.
// Keep every triangle, in stable order within its layer. Only the upper
// material writes depth. No new texture allocations or physics changes.
export function separateSnookerLips(model) {
  for (const [name, materialName] of [['Object_84', 'Pot_corner'], ['Object_90', 'Pot_middle']]) {
    const mesh = model.getObjectByName(name);
    if (!mesh?.isMesh || mesh.material?.name !== materialName || !mesh.material.transparent) continue;
    const g = mesh.geometry;
    if (!g.index || g.groups.length) continue;
    const a = g.index.array, p = g.attributes.position;
    const matrix = mesh.matrix.clone();
    for (let ancestor = mesh.parent; ancestor && ancestor !== model; ancestor = ancestor.parent) {
      matrix.premultiply(ancestor.matrix);
    }
    const e = matrix.elements;
    const height = i => e[1]*p.getX(i) + e[5]*p.getY(i) + e[9]*p.getZ(i) + e[13];
    const top = [], lower = [];
    for (let i = 0; i < a.length; i += 3) {
      const y = (height(a[i]) + height(a[i+1]) + height(a[i+2])) / 3;
      (y > .883 ? top : lower).push(a[i], a[i+1], a[i+2]);
    }
    if (!top.length || !lower.length) continue;
    const collar = mesh.material.clone();
    collar.depthWrite = true;
    a.set(top);
    a.set(lower, top.length);
    g.index.needsUpdate = true;
    g.addGroup(0, top.length, 0);
    g.addGroup(top.length, lower.length, 1);
    mesh.material = [collar, mesh.material];
  }
}
