// @vitest-environment node
import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { nearbyIndex, StreetDetailLayer } from './StreetDetailLayer';

function fixture() {
  const viewer = { x: 0, z: 0 };
  const rows = [
    { x: 0, z: 0, yaw: .1, w: 2, d: 3, startSlope: .1, endSlope: -.1 },
    { x: 150, z: 0, yaw: .2, w: 2, d: 3, startSlope: 0, endSlope: 0 }
  ];
  const mesh = () => new T.InstancedMesh<T.BufferGeometry, T.MeshBasicMaterial>(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial(), rows.length);
  const edge = { kind: 'edge', near: nearbyIndex(rows), mesh: mesh(),
    caps: new T.InstancedBufferAttribute(new Float32Array(rows.length * 2), 2) };
  const bicycle = { kind: 'bicycle', near: nearbyIndex(rows), mesh: mesh() };
  const postMesh = mesh();
  const advance = vi.fn(), select = vi.fn(), signs = vi.fn();
  // The update path uses this fixed fixture source only. Avoid asynchronous
  // loads and canvas so the test isolates real instance buffer state.
  const layer = Object.assign(Object.create(StreetDetailLayer.prototype), {
    dead: false, last: -Infinity, lastPaintX: Infinity, lastPaintZ: Infinity,
    cycling: { advance, select }, signs: [{ update: signs }],
    profile: 'street', signals: () => new Map(), nearPosts: nearbyIndex(rows),
    batches: [edge, bicycle], postMesh, dummy: new T.Object3D(), glyph: undefined
  }) as StreetDetailLayer;
  const attrs = [edge.mesh.instanceMatrix, edge.caps, bicycle.mesh.instanceMatrix, postMesh.instanceMatrix];
  const versions = () => attrs.map(a => a.version);
  const transforms = () => [edge.mesh, bicycle.mesh, postMesh].map(m => Array.from(m.instanceMatrix.array.subarray(0, m.count * 16)));
  const dispose = () => {
    for (const m of [edge.mesh, bicycle.mesh, postMesh]) { m.dispose(); m.geometry.dispose(); m.material.dispose(); }
  };
  return { viewer, layer, edge, bicycle, postMesh, advance, select, signs, attrs, versions, transforms, dispose };
}

it('skips stationary immutable paint/post writes while preserving every-frame and refresh work', () => {
  const f = fixture();
  try {
    f.layer.update(0, f.viewer);
    const first = f.versions(), state = f.transforms();
    expect(first).toEqual([1, 1, 1, 1]);
    expect(f.edge.mesh.count).toBe(2);
    expect(f.postMesh.count).toBe(2);
    expect(f.bicycle.mesh.visible).toBe(false);
    f.layer.update(.1, f.viewer);
    const glyph = new T.Texture();
    // The same transition the async TextureLoader callback performs. Do not
    // require an extra matrix upload just to reveal the now-ready symbol.
    (f.layer as unknown as { glyph?: T.Texture }).glyph = glyph;
    f.layer.update(.25, f.viewer);
    expect(f.versions()).toEqual(first);
    expect(f.transforms()).toEqual(state);
    expect(f.bicycle.mesh.visible).toBe(true);
    expect(f.advance).toHaveBeenCalledTimes(3);
    expect(f.select).toHaveBeenCalledTimes(2);
    expect(f.signs).toHaveBeenCalledTimes(2);
    // A streamed post GLTF may replace only geometry/material at rest.
    f.postMesh.geometry.dispose();
    f.postMesh.geometry = new T.BoxGeometry(.3, .8, .3);
    f.layer.update(.5, f.viewer);
    expect(f.versions()).toEqual(first);
    expect(f.transforms()).toEqual(state);
    glyph.dispose();
  } finally { f.dispose(); }
});

it('keeps original refresh timing for movement/quality and validates clock or viewer changes', () => {
  const f = fixture();
  try {
    f.layer.update(0, f.viewer, false);
    const first = f.versions();
    f.layer.update(.1, f.viewer, true);
    expect(f.versions()).toEqual(first); // existing .25-second throttle
    f.layer.update(.25, f.viewer, true);
    expect(f.versions()).toEqual(first.map(v => v + 1));
    expect(f.edge.mesh.count).toBe(1);
    expect(f.postMesh.count).toBe(1);
    f.layer.update(.5, { x: 150, z: 0 }, true);
    expect(f.edge.mesh.count).toBe(1);
    const m = new T.Matrix4();
    f.edge.mesh.getMatrixAt(0, m);
    expect(m.elements[12]).toBeCloseTo(150);
    const moved = f.versions(), state = f.transforms();
    f.layer.update(.75, { x: NaN, z: 0 }, true);
    f.layer.update(NaN, { x: 150, z: 0 }, true);
    f.layer.update(1, undefined, true);
    expect(f.versions()).toEqual(moved);
    const selectCalls = f.select.mock.calls.length;
    f.layer.update(-1, { x: 150, z: 0 }, true);
    expect(f.select).toHaveBeenCalledTimes(selectCalls + 1);
    expect(f.versions()).toEqual(moved);
    expect(f.transforms()).toEqual(state);
  } finally { f.dispose(); }
});
