import * as THREE from 'three';

/**
 * The competition table is rigid equipment. Batch only its repeated, opaque
 * stock primitives with identical dimensions, materials and draw/shadow
 * properties. Keep the single-piece bed/net and the software geometry path.
 * The parent stage can still change ends; all instances stay in table space.
 */
export function instanceCompetitionEquipment(table: THREE.Group) {
  const groups = new Map<string, THREE.Mesh[]>();
  for (const object of table.children) {
    if (!(object instanceof THREE.Mesh) ||
        object instanceof THREE.InstancedMesh ||
        !(object.material instanceof THREE.MeshStandardMaterial) ||
        object.material.transparent || object.children.length) continue;
    const geometry = object.geometry;
    if (!(geometry instanceof THREE.BoxGeometry ||
          geometry instanceof THREE.PlaneGeometry ||
          geometry instanceof THREE.CylinderGeometry)) continue;
    const key = JSON.stringify([
      object.name, geometry.type, geometry.parameters, object.material.uuid,
      object.renderOrder, object.castShadow, object.receiveShadow,
      object.frustumCulled, object.visible, object.layers.mask
    ]);
    const group = groups.get(key);
    if (group) group.push(object);
    else groups.set(key, [object]);
  }
  for (const parts of groups.values()) {
    if (parts.length < 2) continue;
    const first = parts[0];
    const batch = new THREE.InstancedMesh(first.geometry, first.material, parts.length);
    batch.name = first.name;
    batch.renderOrder = first.renderOrder;
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.frustumCulled = first.frustumCulled;
    batch.visible = first.visible;
    batch.layers.mask = first.layers.mask;
    batch.matrixAutoUpdate = false;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      part.updateMatrix();
      batch.setMatrixAt(i, part.matrix);
      table.remove(part);
      // Only the retained geometry is needed; construction allocated an
      // equivalent buffer for each original mesh.
      if (i > 0 && part.geometry !== first.geometry) part.geometry.dispose();
    }
    batch.instanceMatrix.needsUpdate = true;
    batch.computeBoundingSphere();
    table.add(batch);
  }
  return table;
}
