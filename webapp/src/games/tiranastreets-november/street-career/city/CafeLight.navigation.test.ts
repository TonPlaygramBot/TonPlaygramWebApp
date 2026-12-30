// @vitest-environment node
import * as T from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { BusinessRoom } from './BusinessRoom';
import { bakeCafeLight } from './cafeLight';

afterEach(() => vi.restoreAllMocks());

it('bakes the lamp pools and daylight separately, without affecting the upholstery at night', () => {
  const day = bakeCafeLight(0, 1.83, 1.78);
  const night = bakeCafeLight(1, 1.83, 1.78);
  try {
    expect(day.colorSpace).toBe(T.NoColorSpace);
    expect(day.image.data.byteLength).toBe(64 * 1024);
    const rgb = (t: T.DataTexture, col: number, row: number) => {
      const i = 4 * (row * t.image.width + col);
      return Array.from(t.image.data.slice(i, i + 3));
    };
    // Floor panel, along the window and directly underneath the pendant.
    expect(rgb(day, 32, 61)[2]).toBeGreaterThan(rgb(night, 32, 61)[2]);
    const lamp = rgb(night, 53, 32);
    expect(lamp[0]).toBeGreaterThan(lamp[2]);
    expect(lamp[0]).toBeGreaterThan(rgb(night, 32, 32)[0]);
    expect(lamp).toEqual(rgb(night, 10, 32));
    // Trim and shelf light remain independent of the street illumination.
    expect(rgb(day, 64, 96)).toEqual(rgb(night, 64, 96));
    expect(rgb(day, 64, 96)[0]).toBeLessThan(rgb(day, 96, 96)[0]);
    expect(rgb(night, 104, 49)[0]).toBeGreaterThan(rgb(night, 104, 43)[0]);
  } finally {
    day.dispose();
    night.dispose();
  }
});

it('shares one bake through late finishes and disposes it once, even with a missing texture', () => {
  const pending: NonNullable<Parameters<T.TextureLoader['load']>[1]>[] = [];
  vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation((_, onLoad) => {
    if (onLoad) pending.push(onLoad);
    return new T.Texture<HTMLImageElement>();
  });
  const room = new BusinessRoom(2, vi.fn());
  const light = bakeCafeLight(0.5, 1.734, 1.78);
  const dispose = vi.spyOn(light, 'dispose');
  room.setCafeLight(light);
  for (const kind of ['box', 'stone', 'wood', 'wall'] as const)
    room.part(kind, 0xffffff, 0, 0, 0, 1, 1, 1);
  room.build();
  const compile = (index: number) => {
    const { material } = room.group.children[index] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
    const shader = { ...T.ShaderLib.standard, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0];
    material.onBeforeCompile(shader, {} as T.WebGLRenderer);
    expect(shader.uniforms.cafeLight.value).toBe(light);
    expect(shader.fragmentShader.match(/texture2D\(cafeLight/g)).toHaveLength(1);
    return shader;
  };
  try {
    expect(pending).toHaveLength(3);
    expect(room.group.children).toHaveLength(4);
    compile(0);
    expect(compile(1).vertexShader).not.toContain('patchIndex');
    pending[0](new T.Texture<HTMLImageElement>());
    pending[2](new T.Texture<HTMLImageElement>());
    expect(compile(1).vertexShader).toContain('patchIndex');
    expect(compile(1).fragmentShader).toContain('sampledDiffuseColor.g');
    compile(2);
    expect(compile(3).vertexShader).toContain('vNormalMapUv = metric');
  } finally {
    room.dispose();
    room.dispose();
  }
  expect(dispose).toHaveBeenCalledTimes(1);
  const late = new T.Texture<HTMLImageElement>();
  const lateDispose = vi.spyOn(late, 'dispose');
  pending[1](late);
  expect(lateDispose).toHaveBeenCalledTimes(1);
});
