// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, expect, it, vi } from 'vitest';
import { createForceLOD } from './forceLOD';
import { prepareForceUniform } from './forceUniformMaterials';
import { disposeWeaponResources } from './weaponModelResources';

afterEach(() => vi.unstubAllGlobals());

it.each(['fnsh', 'shqiponja', 'patrol', 'traffic'])('%s keeps its authored cloth and rig under Career tailoring', async unit => {
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1024, height: 1024, close() {} }));
  const id = unit + '_officer';
  const assets = new URL('../../../public/assets/tirana-streets/albanian-forces/', import.meta.url);
  const bytes = readFileSync(new URL('glb/' + id + '.glb', assets));
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const meshes: T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>[] = [];
  gltf.scene.traverse(mesh => {
    if (mesh instanceof T.SkinnedMesh && mesh.material instanceof T.MeshStandardMaterial) meshes.push(mesh as typeof meshes[number]);
  });
  const armour = unit === 'fnsh' || unit === 'shqiponja';
  const vest = meshes.find(m => m.geometry.attributes.position.count === (armour ? 6024 : 488) &&
    ['Ballistic nylon', 'Police blue vest', 'Traffic fluorescent vest'].includes(m.material.name))!;
  const { geometry, material } = vest;
  const { uv, position, skinIndex, skinWeight } = geometry.attributes;
  const { normalMap, roughnessMap } = material;
  try {
    prepareForceUniform(gltf.scene, id);
    expect(material.map).toBeNull();
    expect(geometry.hasAttribute('uv1')).toBe(false);
    prepareForceUniform(gltf.scene, id, true);
    const { map } = material;
    const uv1 = geometry.attributes.uv1;
    expect(map).toBeInstanceOf(T.DataTexture);
    expect(map?.channel).toBe(1);
    expect(map?.colorSpace).toBe(T.SRGBColorSpace);
    expect(map?.generateMipmaps).toBe(true);
    expect(uv1.count).toBe(position.count);
    expect(uv1.normalized).toBe(true);
    expect(geometry.attributes.position).toBe(position);
    expect(geometry.attributes.uv).toBe(uv);
    expect(geometry.attributes.skinIndex).toBe(skinIndex);
    expect(geometry.attributes.skinWeight).toBe(skinWeight);
    expect(material.normalMap).toBe(normalMap);
    expect(material.roughnessMap).toBe(roughnessMap);
    for (const m of meshes) {
      if (m.material === material && m !== vest) {
        expect(m.geometry.attributes.uv1.array.every(value => value === 0)).toBe(true);
      } else if (m !== vest) expect(m.geometry.hasAttribute('uv1')).toBe(false);
    }
    if (armour) {
      const patch = JSON.parse(readFileSync(new URL('lod/' + id + '.json', assets), 'utf8'));
      const lod = createForceLOD(gltf, patch);
      try { expect(lod.get(geometry)?.attributes.uv1).toBe(uv1); }
      finally { lod.forEach(g => g.dispose()); }
    } else {
      const bands = meshes.find(m => m.material.name === 'Reflective marking')!.geometry.attributes.position;
      for (let i = 0; i < bands.count; i++) expect(Math.abs(bands.getX(i))).toBeLessThan(.161);
    }
    prepareForceUniform(gltf.scene, id, true);
    expect(material.map).toBe(map);
    expect(geometry.attributes.uv1).toBe(uv1);
  } finally {
    disposeWeaponResources([gltf.scene]);
  }
});
