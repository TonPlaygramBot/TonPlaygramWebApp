// @vitest-environment node
import * as T from 'three';
import { expect, it, vi } from 'vitest';
import { loadGameFloor, releaseTree } from './gameFloor';
import { VENUE_SITES } from './venueSites.mjs';
import { streetFixture, outdoorSetting } from './VenueFixtures';

it('renders every outdoor station with bounded geometry and frees all batches on departure', () => {
  for (const site of VENUE_SITES) {
    const root = streetFixture(site);
    const meshes = root.getObjectsByProperty('isMesh', true) as T.Mesh[];
    const release = vi.fn();
    for (const mesh of meshes) mesh.geometry.addEventListener('dispose', release);
    expect(meshes.length).toBeGreaterThan(0);
    expect(meshes.length).toBeLessThanOrEqual(2);
    const bounds = new T.Box3().setFromObject(root);
    expect(bounds.max.y).toBeGreaterThanOrEqual(.75);
    expect(bounds.min.y).toBeGreaterThanOrEqual(-.081);
    if (site.id === 'west') {
      expect(root.getObjectByName('Tennis net')).toBeTruthy();
      expect(bounds.max.x).toBeCloseTo(6.5);
      expect(bounds.max.z).toBeCloseTo(3.3);
    }
    releaseTree(root);
    expect(release).toHaveBeenCalledTimes(meshes.length);
  }
});

it('shows full-size court tennis and a separate waist-high table for ping pong', async () => {
  const controller = new AbortController();
  for (const slug of ['tennisroyal', 'tabletennisroyal']) {
    const floor = await loadGameFloor(slug, controller.signal, () => {});
    const size = new T.Box3().setFromObject(floor.root).getSize(new T.Vector3());
    if (slug === 'tennisroyal') {
      expect(size.x).toBe(16);
      expect(size.z).toBe(32);
    } else {
      expect(size.x).toBeCloseTo(1.56);
      expect(size.z).toBeCloseTo(2.74);
    }
    floor.dispose();
  }
  controller.abort();
});

it('shares park foliage with another street visit and releases the final lease only once',async()=>{
  const tree=new T.Texture(),dispose=vi.fn(),changed=vi.fn();
  tree.addEventListener('dispose',dispose);
  const load=vi.spyOn(T.TextureLoader.prototype,'loadAsync').mockResolvedValue(tree);
  try{
    const a=outdoorSetting(changed),b=outdoorSetting(changed);
    releaseTree(a);
    await new Promise(resolve=>setTimeout(resolve,0));
    expect(load).toHaveBeenCalledTimes(1);
    expect(dispose).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledTimes(1);
    // Four fixture draws plus the shared Tirana park shader on the lawn.
    const meshes=b.getObjectsByProperty('isMesh',true) as T.Mesh[];
    expect(meshes).toHaveLength(5);
    expect(meshes.filter(m=>m.userData.borrowedMap===tree)).toHaveLength(1);
    const lawns=meshes.filter(m=>!Array.isArray(m.material)&&m.material.customProgramCacheKey()==='tirana-park-leafy-grass-v1');
    expect(lawns).toHaveLength(1);
    const release=vi.fn();
    lawns[0].geometry.addEventListener('dispose',release);
    releaseTree(b);
    expect(release).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);
  }finally{load.mockRestore();}
});

it('keeps real-scale trees and flowerbeds outside the full 16 by 32 metre tennis apron',()=>{
  const terrace=outdoorSetting(()=>{},true);
  const batches=terrace.children.filter(n=>n instanceof T.InstancedMesh);
  expect(batches).toHaveLength(2);
  for(const n of batches){
    const box=new T.Box3().setFromObject(n);
    expect(box.max.z).toBeLessThan(-16);
    expect(box.max.y).toBeLessThan(9);
  }
  releaseTree(terrace);
});
