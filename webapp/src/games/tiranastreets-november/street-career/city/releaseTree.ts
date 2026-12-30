import * as T from 'three';

// Only resources belonging to this visit. Card backs use the game's shared cache.
export function releaseTree(root: T.Object3D) {
  root.removeFromParent();
  const resources = new Set<T.Material | T.BufferGeometry | T.Texture>();
  root.traverse((node) => {
    if (!(node instanceof T.Mesh || node instanceof T.Line)) return;
    if (node instanceof T.InstancedMesh) node.dispose();
    resources.add(node.geometry);
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      resources.add(mat);
      for (const v of Object.values(mat))
        if (v instanceof T.Texture && v !== node.userData.backTexture && v !== node.userData.borrowedMap) resources.add(v);
    }
    if (node.userData.hiddenMaterial) resources.add(node.userData.hiddenMaterial);
  });
  resources.forEach((r) => r.dispose());
  root.clear();
}
