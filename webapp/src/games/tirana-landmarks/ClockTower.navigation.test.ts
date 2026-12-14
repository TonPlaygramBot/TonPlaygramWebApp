// @vitest-environment node
import {expect, it, vi} from 'vitest';
import * as T from 'three';
import {NativeLandmarkLayer} from './NativeLandmarkLayer';
import {resolveNativeLandmarks} from './nativeLocations.mjs';
import {WORLD} from '../tiranastreets-november/shared/centralWorld.mjs';

it('keeps the clock tower belfry open on all sides and shares the masonry tile across LODs', () => {
  const site = resolveNativeLandmarks(WORLD).landmarks.find(l => l.id === 'clock')!;
  const layer = new NativeLandmarkLayer([site]);
  const [lod] = layer.lods;
  expect(lod.position.toArray()).toEqual([site.x,site.groundY,site.z]);
  let stone: T.Texture | null = null;
  for (const {object} of lod.levels.slice(0,2)) {
    const meshes = object.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
    const shaft = meshes.find(m => m.name.endsWith(':stone'))!;
    expect(shaft.geometry.attributes.uv.count).toBe(shaft.geometry.attributes.position.count);
    if (stone) expect(shaft.material.map).toBe(stone);
    stone = shaft.material.map;
    expect(stone?.name).toBe('Tirana:clock:stone');
    expect(meshes).toHaveLength(5);
    // Test in model coordinates before the group is positioned in the city.
    for (const yaw of [0, Math.PI*.5, Math.PI, Math.PI*1.5]) {
      const view = new T.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const first = (y:number, offset=0) => {
        const start = new T.Vector3(offset,y,10).applyAxisAngle(new T.Vector3(0,1,0),yaw);
        return new T.Raycaster(start, view).intersectObjects(meshes, false)[0];
      };
      expect(first(28.24)).toBeUndefined();
      expect(first(28.24,.76)?.object.name).toMatch(/:pale$/);
      expect(first(25.05)?.distance).toBeLessThan(7.4);
      expect(first(14)?.distance).toBeCloseTo(7.2);
      expect(first(31)?.object.name).toMatch(/:slate$/);
    }
  }
  const release = vi.spyOn(stone!, 'dispose');
  layer.dispose();
  layer.dispose();
  expect(release).toHaveBeenCalledOnce();
});
