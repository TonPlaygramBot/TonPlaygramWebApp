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

it('changes only the clock stone texture and tint when Tirana 27 opts in', () => {
  const landmarks = resolveNativeLandmarks(WORLD).landmarks;
  const sites = landmarks.filter(l => l.id === 'clock' || l.id === 'mosque');
  const original = new NativeLandmarkLayer(sites);
  const reviewed = new NativeLandmarkLayer(sites, {weatheredClock:true});
  for (const [i, baseline] of original.lods.entries()) {
    const updated = reviewed.lods[i];
    expect(updated.position.toArray()).toEqual(baseline.position.toArray());
    expect(updated.rotation.toArray()).toEqual(baseline.rotation.toArray());
    for (const [j, {object}] of baseline.levels.entries()) {
      const next = updated.levels[j].object;
      expect(next.children.map(m=>m.name)).toEqual(object.children.map(m=>m.name));
      for (const [k, part] of (object.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]).entries()) {
        const other = next.children[k] as typeof part;
        for (const a of Object.keys(part.geometry.attributes)) {
          expect(other.geometry.getAttribute(a).array).toEqual(part.geometry.getAttribute(a).array);
        }
        const changed = baseline.name.endsWith(':clock') && part.name.endsWith(':stone');
        if (changed) {
          const img = part.material.map!.image, newImg = other.material.map!.image;
          expect([newImg.width,newImg.height]).toEqual([img.width,img.height]);
          expect(newImg.data.length).toBe(img.data.length);
          expect(newImg.data).not.toEqual(img.data);
          expect(other.material.color.getHex()).toBe(0xded0bc);
          expect(other.material.roughness).toBe(part.material.roughness);
          expect(other.material.bumpMap).toBeNull();
        } else {
          expect(other.material.color.toArray()).toEqual(part.material.color.toArray());
          expect(other.material.roughness).toBe(part.material.roughness);
        }
      }
    }
  }
  original.dispose();
  reviewed.dispose();
});
