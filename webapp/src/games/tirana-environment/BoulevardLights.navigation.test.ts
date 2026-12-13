// @vitest-environment node
import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { BoulevardLights } from './BoulevardLights';

it('streams the same overhead spans at walking and driving speeds, with independent day and night light',()=>{
  const flag=new T.Texture();
  const load=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation((url,done)=>{
    expect(url).toMatch(/^data:image\/svg\+xml/);
    done?.(flag);
    return flag;
  });
  const layer=new BoulevardLights();
  try {
    layer.update({x:1700,z:420});
    expect(layer.group.visible).toBe(false);
    expect(load).not.toHaveBeenCalled();
    const viewer={x:48,z:300};
    layer.update(viewer);
    expect(layer.group.children.length).toBe(3);
    const [wire,globes,flags]=layer.group.children as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[];
    expect(flags.material.map).toBe(flag);
    const full=globes.count;
    expect(full).toBeGreaterThan(3);
    for (const mesh of [wire,globes,flags]) {
      mesh.geometry.computeBoundingBox();
      expect(mesh.geometry.boundingBox!.min.y).toBeGreaterThan(6);
      expect(mesh.count).toBe(full);
    }
    const version=globes.instanceMatrix.version;
    layer.setNight(1);
    layer.update(viewer);
    expect(globes.instanceMatrix.version).toBe(version);
    expect(globes.material.emissiveIntensity).toBeGreaterThan(1);
    layer.update(viewer,true);
    expect(globes.count).toBeLessThan(full);
    layer.update({x:0,z:-300});
    expect(layer.group.visible).toBe(false);
    layer.update(viewer);
    expect(globes.count).toBe(full);
    expect(load).toHaveBeenCalledOnce();
    const disposed=vi.spyOn(flag,'dispose');
    layer.dispose();
    layer.dispose();
    expect(disposed).toHaveBeenCalledOnce();
    expect(layer.group.children).toHaveLength(0);
  } finally {
    load.mockRestore();
    layer.dispose();
  }
});

it('releases a late texture after the boulevard is retired',()=>{
  let complete:((texture:T.Texture)=>void)|undefined;
  const texture=new T.Texture(), disposed=vi.spyOn(texture,'dispose');
  const load=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation((_,done)=>{
    complete=done;
    return texture;
  });
  try {
    const layer=new BoulevardLights();
    layer.update({x:89,z:500});
    layer.dispose();
    complete?.(texture);
    expect(disposed).toHaveBeenCalledOnce();
    expect(layer.group.visible).toBe(false);
  } finally { load.mockRestore(); }
});
