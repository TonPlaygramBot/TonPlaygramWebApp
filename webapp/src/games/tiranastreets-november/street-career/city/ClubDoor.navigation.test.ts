import { afterEach, expect, it, vi } from 'vitest';
import * as T from 'three';
import { CityMarkers } from './CityMarkers';
import { clubFront } from './ClubFront';
import { releaseTree } from './releaseTree';
import { CITY_VENUES, clubDestination } from './venues.mjs';
import { groundHeight } from '../../../tirana-east/terrainCore.mjs';

afterEach(() => vi.restoreAllMocks());

it('keeps the 23 shopfronts against their owning wall in two draws and releases each sign', () => {
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    fillRect(){}, fillText(){}, beginPath(){}, arc(){}, moveTo(){}, lineTo(){}, fill(){}
  } as unknown as CanvasRenderingContext2D);
  for (const hall of CITY_VENUES) {
    if (!hall.door) continue;
    const model = clubFront(hall);
    expect(model.rotation.y).toBe(hall.door.yaw);
    expect(model.children).toHaveLength(2);
    model.rotation.y = 0;
    const bounds = new T.Box3().setFromObject(model);
    expect(bounds.min.z).toBeGreaterThan(0);
    expect(bounds.max.z).toBeLessThan(.30);
    expect(bounds.max.y).toBeLessThan(3);
    expect(bounds.max.x).toBeLessThan(1.47);
    const sign = model.children[1] as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
    const release = vi.fn();
    sign.material.map!.addEventListener('dispose',release);
    releaseTree(model);
    expect(release).toHaveBeenCalledOnce();
  }
});

it('streams the actual club and tables only on approach, retains them across the boundary, then disposes',async()=>{
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
  const markers = new CityMarkers();
  const club = CITY_VENUES.find(v=>v.id==='blloku')!;
  const stop = clubDestination(club);
  const door = club.door!;
  const park = CITY_VENUES.find(v=>v.id==='park-248993659')!;
  const front = () => markers.group.getObjectByName('TPG · blloku · entrance');
  const table = () => markers.group.getObjectByName('TPG · '+park.id+' · domino-royal');
  try {
    markers.update(stop,[]);
    expect(front()).toBeUndefined();
    await vi.waitFor(()=>{markers.update(stop,[]);expect(front()).toBeTruthy();},{timeout:10000});
    const original = front()!;
    expect(original.position.y).toBeCloseTo(groundHeight(door.x,door.z)+.08);
    markers.update({x:door.x+120,z:door.z},[]);
    expect(front()).toBe(original);
    const dispose = vi.fn();
    (original.children[0] as T.Mesh).geometry.addEventListener('dispose',dispose);
    markers.update(park,[]);
    expect(dispose).toHaveBeenCalledOnce();
    await vi.waitFor(()=>{markers.update(park,[]);expect(table()).toBeTruthy();},{timeout:10000});
    expect(markers.group.getObjectByName('TPG · '+park.id+' · murlanroyale')).toBeTruthy();
    expect(front()).toBeUndefined();
  } finally {
    markers.dispose();
  }
  markers.update(stop,[]);
  expect(markers.group.children).toHaveLength(0);
});
