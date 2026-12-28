import { strict as assert } from 'node:assert';
import { test, mock } from 'node:test';
import * as T from 'three';
import { maskHead } from './firstPersonShadow.ts';

function makeSkin(grouped) {
  const body = new T.Bone(), head = new T.Bone();
  body.name = 'Spine'; head.name = 'Head'; body.add(head);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(36), 3));
  const weights = new Float32Array(48), indices = new Uint16Array(48);
  for (let i = 0; i < 12; i++) {
    // One vertex over the cutoff masks the entire triangle. The other
    // triangle has a small head influence, insufficient to hide it.
    weights[i*4] = i % 6 === 0 ? 0.31 : 0.2;
    weights[i*4+1] = 1 - weights[i*4];
    indices[i*4] = 1;
  }
  geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
  geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4));
  if (grouped) {
    geometry.setIndex(Array.from({length: 12}, (_,i) => i));
    geometry.addGroup(0, 6, 0);
    geometry.addGroup(6, 6, 1);
  }
  const mat = new T.MeshStandardMaterial();
  const actor = new T.Group(), mesh = new T.SkinnedMesh(geometry, grouped ? [mat, mat] : mat);
  actor.add(body, mesh);
  mesh.bind(new T.Skeleton([body, head]));
  return {actor, mesh, geometry};
}

for (const grouped of [false, true]) {
  test(`uses one skin and restores the eye cut after each shadow pass (grouped=${grouped})`, () => {
    const {actor, mesh, geometry} = makeSkin(grouped);
    const before = mock.fn(), after = mock.fn();
    mesh.onBeforeShadow = before;
    mesh.onAfterShadow = after;
    const release = maskHead(actor);
    const active = mesh.geometry;
    assert.notEqual(active, geometry);
    assert.equal(actor.children.filter(child => child instanceof T.SkinnedMesh).length, 1);
    assert.equal(mesh.castShadow, true);
    const dispose = mock.method(active, 'dispose');
    const ranges = grouped ? active.groups : [active.drawRange];
    const visible = () => ranges.flatMap(r => Array.from(active.index.array.slice(r.start,r.start+r.count)));
    assert.deepEqual(visible(), [3,4,5,9,10,11]);
    for (let i=0; i<2; i++) {
      mesh.onBeforeShadow();
      assert.deepEqual(visible().sort((a,b)=>a-b), Array.from({length:12},(_,i)=>i));
      mesh.onAfterShadow();
      assert.deepEqual(visible(), [3,4,5,9,10,11]);
    }
    assert.equal(before.mock.callCount(), 2);
    assert.equal(after.mock.callCount(), 2);
    assert.equal(active.index.version, 0);
    assert.equal(geometry.drawRange.count, Infinity);
    if (grouped) {
      assert.deepEqual(geometry.groups.map(g=>g.count), [6,6]);
      assert.deepEqual(Array.from(geometry.index.array), Array.from({length:12},(_,i)=>i));
    } else assert.equal(geometry.index, null);
    release();
    assert.equal(mesh.geometry, geometry);
    assert.equal(mesh.castShadow, false);
    assert.equal(mesh.frustumCulled, true);
    assert.equal(mesh.onBeforeShadow, before);
    assert.equal(mesh.onAfterShadow, after);
    assert.equal(dispose.mock.callCount(), 1);
  });
}
