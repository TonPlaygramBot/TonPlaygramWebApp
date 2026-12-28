// @vitest-environment node
import { it, expect } from 'vitest';
import type { Mesh, MeshStandardMaterial } from 'three';
import exclusive from '../assets/ludo-presentation.json';
import shared from '../assets/ludo-shared.json';
import { createLudoBlenderModel } from './ludoBlenderMeshes';

it('keeps all 23 Blender models in the synchronous Ludo API with a single source per mesh', () => {
  expect(exclusive.generator).toBe(shared.generator);
  expect(Object.keys(shared.models)).toEqual(['missile']);
  expect(exclusive.models).not.toHaveProperty('missile');
  const models = { ...exclusive.models, ...shared.models };
  expect(Object.keys(models)).toHaveLength(23);
  for (const [key, parts] of Object.entries(models)) {
    const model = createLudoBlenderModel(key);
    expect(model.name).toBe('blender-' + key);
    expect(model.children).toHaveLength(Object.keys(parts).length);
    for (const [name, part] of Object.entries(parts)) {
      const mesh = model.getObjectByName(key + '-' + name) as Mesh;
      const palette = shared.materials[name as keyof typeof shared.materials];
      expect(mesh.geometry.getAttribute('position').count * 3).toBe(part.positions.length);
      expect(mesh.geometry.getIndex()?.count).toBe(part.indices.length);
      const material = mesh.material as MeshStandardMaterial;
      expect(material.color.toArray()).toEqual(palette.color);
      expect(material.roughness).toBe(palette.roughness);
      expect(material.metalness).toBe(palette.metalness);
    }
    model.userData.dispose();
  }
  expect(() => createLudoBlenderModel('missing')).toThrow('Missing Blender Ludo model');
});
