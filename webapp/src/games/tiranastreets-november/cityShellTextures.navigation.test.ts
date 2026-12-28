// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import * as T from 'three';
import { applyCityShellMaps, CityAssetLoader, prepareCityAssetTextures } from './CityAssetLoader';
import { loadSoloFacadeTextures } from './soloFacadeTextures';

afterEach(() => vi.unstubAllGlobals());

it('uses the shipped city samplers without cloning or invalidating them during shell and photo staging', async () => {
  // Node has no JPEG decoder. Let GLTFLoader parse the real scene, textures,
  // samplers and sources, substituting only the browser bitmap decode.
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 512, height: 512 }));
  const loader = new CityAssetLoader();
  const bytes = readFileSync(new URL('../../../public/assets/tirana-streets/city.glb', import.meta.url));
  try {
    const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
    prepareCityAssetTextures(scene, 16, { scalarMapLimit: 2 });
    const surfaces = new Set<T.MeshStandardMaterial>();
    scene.traverse(node => {
      if (node instanceof T.Mesh && /RedBrick|Concrete/.test(node.material.name)) surfaces.add(node.material);
    });
    expect(surfaces.size).toBeGreaterThan(0);
    const materials = Array.from({ length: 8 }, () => new T.MeshStandardMaterial());
    const worldTextures = new Set<T.Texture>();
    const disposed = vi.fn();
    const slots = ['map', 'normalMap', 'roughnessMap'] as const;
    materials.forEach((material, i) => {
      const surface = [...surfaces][i % surfaces.size];
      const versions = slots.map(key => surface[key]!.source.version);
      applyCityShellMaps(material, surface, worldTextures);
      for (const key of slots) {
        expect(material[key]).toBe(surface[key]);
        surface[key]!.addEventListener('dispose', disposed);
      }
      expect(slots.map(key => material[key]!.source.version)).toEqual(versions);
      expect(slots.map(key => material[key]!.anisotropy)).toEqual([8, 8, 2]);
    });
    expect(worldTextures.size).toBe(0);
    await loadSoloFacadeTextures({
      materials, worldTextures, maxAnisotropy: 16, isDisposed: () => false,
      load: async () => new T.Texture(),
    });
    expect(disposed).not.toHaveBeenCalled();
    expect(worldTextures.size).toBe(4);
    expect(materials.every(m => worldTextures.has(m.map!) && !m.roughnessMap && !m.normalMap)).toBe(true);
  } finally {
    loader.dispose();
  }
});

it('keeps independent UV overrides replaceable without changing the source or its scalar budget', () => {
  const original = new T.Texture();
  original.repeat.set(2, 3);
  original.anisotropy = 2;
  const material = new T.MeshStandardMaterial();
  const worldTextures = new Set<T.Texture>();
  applyCityShellMaps(material, new T.MeshStandardMaterial({ roughnessMap: original }), worldTextures);
  const shell = material.roughnessMap!;
  expect(shell).not.toBe(original);
  expect(worldTextures.has(shell)).toBe(true);
  expect(shell.source).toBe(original.source);
  expect(shell.anisotropy).toBe(2);
  expect(shell.repeat.toArray()).toEqual([1, 1]);
  expect([shell.wrapS, shell.wrapT]).toEqual([T.RepeatWrapping, T.RepeatWrapping]);
  expect(original.repeat.toArray()).toEqual([2, 3]);
  expect(original.wrapS).toBe(T.ClampToEdgeWrapping);
});
