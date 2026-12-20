import * as T from 'three';
import type { begin } from './campaign.mjs';
import { chalkChip } from './arcadeEffects';
import { crystal, ornament } from './surgeFX';
import { supplyLimits, supplySites } from './streetSupplies.mjs';

type March = ReturnType<typeof begin>;

// The blue underlay identifies the small ink chips. Chalk and flare
// pickups use only their own models in Free Protest.
export function createSupplyView() {
  const group = new T.Group();
  group.name = 'Furnizime';
  const capacity = supplySites[0].length;
  const chips = chalkChip(capacity * 4);
  const glass = crystal(capacity * 2);
  const trim = new T.InstancedMesh(ornament(false), new T.MeshStandardMaterial({
    vertexColors: true, metalness: .37, roughness: .24, emissive: 0x3e1705
  }), capacity * 2);
  const marks = new T.InstancedMesh(new T.RingGeometry(.89, 1, 36).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({toneMapped:false, polygonOffset:true, polygonOffsetFactor:-3}), capacity);
  const batches = [chips, glass, trim, marks];
  // Cache the visible count and ring brightness. Most frames only move
  // Turi, so none of the four instance buffers need another upload.
  const visible = new Int8Array(capacity);
  let district = -1;
  const pose = new T.Object3D(), tint = new T.Color();
  const offsets = [[-.11, .03], [.13, .08], [.035, -.12], [-.14, -.12]];
  glass.renderOrder = 3;
  group.visible = false;
  for (const mesh of batches) {
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    // The street frame can change between draws. Use the per-pile
    // distance check below, never a stale InstancedMesh bounding sphere.
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
  }

  function update(s: March) {
    const t = s.tour;
    group.visible = false;
    if (!t?.supplies || t.walking || (t.ride?.active ?? -1) >= 0 || s.outcome) return;
    const stock = s.duel.player.ammo, remaining = t.supplies[t.district];
    const sites = supplySites[t.district];
    let changed = district !== t.district;
    district = t.district;
    for (let i = 0; i < sites.length; i++) {
      const {x,z,kind} = sites[i];
      const next = (s.player.x-x)**2 + (s.player.z-z)**2 > 20**2 ? 0 :
        kind === 'ink' && stock[kind] >= supplyLimits[kind] ? -remaining[i] : remaining[i];
      if (next !== visible[i]) {
        visible[i] = next;
        changed = true;
      }
    }
    if (!changed) {
      group.visible = chips.count > 0 || glass.count > 0;
      return;
    }
    for (const mesh of batches) mesh.count = 0;
    for (let i = 0; i < sites.length; i++) {
      if (!visible[i]) continue;
      const count = Math.abs(visible[i]), full = visible[i] < 0, {x,z,kind} = sites[i];
      if (kind === 'ink') {
        pose.position.set(x,.062,z);
        pose.rotation.set(0,0,0);
        pose.scale.setScalar(full ? .28 : .38);
        pose.updateMatrix();
        marks.setColorAt(marks.count, tint.setHex(0x84e5ff).multiplyScalar(full ? .36 : 1));
        marks.setMatrixAt(marks.count++,pose.matrix);
      }
      for (let n = 0; n < count; n++) {
        const dx = count === 1 ? 0 : offsets[n][0], dz = count === 1 ? 0 : offsets[n][1];
        pose.rotation.y = i * 1.142 + n * 2.23;
        if (kind === 'flare') {
          pose.position.set(x+dx, .22, z+dz);
          pose.scale.setScalar(1.2);
          pose.updateMatrix();
          glass.setMatrixAt(glass.count++, pose.matrix);
          trim.setMatrixAt(trim.count++, pose.matrix);
        } else {
          const size = kind === 'chalk' ? .10 : .065;
          pose.position.set(x+dx, .06 + size * .59, z+dz);
          pose.scale.setScalar(size);
          pose.updateMatrix();
          chips.setMatrixAt(chips.count++, pose.matrix);
        }
      }
    }
    group.visible = chips.count > 0 || glass.count > 0;
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
    if (marks.instanceColor) marks.instanceColor.needsUpdate = true;
  }

  function dispose() {
    group.removeFromParent();
    group.clear();
    for (const mesh of batches) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  return {group, update, dispose};
}
