// @vitest-environment node
import { test,expect } from 'vitest';
import * as T from 'three';
import { streetTwilight, wetStreetPresentation } from './wetStreetPresentation.mjs';
import { RainPuddles } from './RainPuddles';
import { WORLD } from '../tiranastreets/shared/world.mjs';

test('clear or barely misting streets never show blue slabs or stale visible puddles',()=>{
  for(const wetness of [0,.5,1]){
    const dry=wetStreetPresentation(0,wetness);
    expect(dry.film).toBe(0);expect(dry.pooled).toBe(0);
    expect(dry.roughnessScale).toBe(1);expect(dry.asphaltValue).toBe(1);
  }
  const light=wetStreetPresentation(.12,.7);
  expect(light.film).toBeGreaterThan(0);expect(light.pooled).toBe(0);
  const heavy=wetStreetPresentation(1,1);
  expect(heavy.pooled).toBe(1);expect(heavy.roughnessScale).toBeGreaterThan(.4);
  expect(heavy.puddleRoughness).toBeGreaterThan(.1);
});

test('golden lights and blue-hour fill are bounded, subdued by clouds, and vanish at noon',()=>{
  const clear=streetTwilight({golden:.8,night:.28,cloud:.1});
  const cloud=streetTwilight({golden:.8,night:.28,cloud:1});
  expect(clear.warm).toBeGreaterThan(cloud.warm);
  expect(clear.blue).toBeGreaterThan(cloud.blue);
  expect(streetTwilight({golden:0,night:0,cloud:.1})).toEqual({warm:0,blue:0});
});

test('mapped puddles use one neutral, non-metallic batch and are removed in clear weather',()=>{
  const p=new RainPuddles();
  const road=WORLD.roads.find(r=>!r.walk&&!r.bridge&&!r.tunnel&&r.w>7&&r.name?.includes('Kombit'))!;
  const viewer={x:(road.a[0]+road.b[0])/2,z:(road.a[1]+road.b[1])/2};
  expect(p.group.visible).toBe(false);
  p.update(1,viewer,1,1,true);
  const mesh=p.group.children[0] as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
  expect(mesh.count).toBeGreaterThan(0);
  expect(mesh.count).toBeLessThanOrEqual(60);
  expect(mesh.material.metalness).toBe(0);
  expect(mesh.material.color.r).toBe(mesh.material.color.b);
  p.update(2,viewer,1,0,true);
  expect(p.group.visible).toBe(false);
  p.dispose();
  expect(p.group.children).toHaveLength(0);
});
