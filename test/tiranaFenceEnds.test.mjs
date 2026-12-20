import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { FENCE_RAILS, POST_TOP } from '../webapp/src/games/tirana-environment/fenceProfile.mjs';
import { fenceCloseUp, hedgeUnit } from '../webapp/src/games/tirana-environment/perimeterFinishes.ts';

test('metal sockets join the offset upper rail on both ends and the two rain caps meet over one post', () => {
  const material = new T.MeshBasicMaterial();
  for (const [style, budget] of [['metal-rail', 244], ['wire-mesh', 204]]) {
    const geometry = fenceCloseUp(style);
    try {
      assert.ok(geometry.index.count / 3 <= budget);
      const mesh = new T.Mesh(geometry, material);
      const [, y, center, , , depth] = FENCE_RAILS[style][1];
      for (const side of [-1, 1]) {
        for (const face of [-1, 1]) {
          const hit = (x, h) => new T.Raycaster(new T.Vector3(side * x, h, face),
            new T.Vector3(0, 0, -face)).intersectObject(mesh)[0];
          // Between the two outer pickets, then against the sleeve.
          const beam = hit(.36, y), socket = hit(.433, y);
          assert.ok(Math.abs(beam.point.z - center - face * depth / 2) < 1e-6);
          assert.ok(face * (socket.point.z - beam.point.z) > .02);
          assert.ok(socket.face.normal.x * side < 0 && socket.face.normal.z * face > 0);
          const foot = hit(.47, .041), shaft = hit(.47, .5);
          assert.ok(face * (foot.point.z - shaft.point.z) > .05);
          assert.ok(foot.face.normal.y > 0);
        }
        const fromAbove = x => new T.Raycaster(new T.Vector3(side * x, 2, 0),
          new T.Vector3(0, -1, 0)).intersectObject(mesh)[0];
        const slope = fromAbove(.459), crest = fromAbove(.49999);
        assert.ok(slope.point.y + .01 < crest.point.y && Math.abs(crest.point.y - POST_TOP) < .00001);
        assert.ok(slope.face.normal.x * side < 0 && slope.face.normal.y > 0);
      }
    } finally { geometry.dispose(); }
  }
  material.dispose();
});

test('rotated hedge ends join across LOD and each folded leaf touches the shell only at its stem', () => {
  const near = hedgeUnit(true), far = hedgeUnit(false);
  const core = new T.Mesh(far, new T.MeshBasicMaterial({side: T.DoubleSide}));
  try {
    assert.ok(near.index.count / 3 <= 250 && far.index.count / 3 <= 88);
    const surface = far.attributes.position, p = near.attributes.position;
    const point = i => new T.Vector3().fromBufferAttribute(p, i);
    const left = new Set(), right = new Set();
    for (let i = 0; i < surface.count; i++) {
      const v = point(i);
      assert.ok(v.equals(new T.Vector3().fromBufferAttribute(surface, i)));
      if (v.x === -.5) left.add([v.y, -v.z].join(','));
      if (v.x === .5) right.add([v.y, v.z].join(','));
    }
    assert.equal(left.size, 10);
    assert.deepEqual(left, right);
    const leaves = (p.count - surface.count) / 4;
    assert.equal(leaves, 81);
    for (let i = surface.count; i < p.count; i += 4) {
      const root = point(i);
      for (const offset of [1, 2, 3]) {
        const outward = point(i + offset).sub(root);
        const eye = root.clone().addScaledVector(outward, 1.4);
        const hit = new T.Raycaster(eye, outward.normalize().negate()).intersectObject(core)[0];
        assert.ok(hit && hit.point.distanceTo(root) < 1e-5, 'buried or floating leaf at ' + i);
      }
    }
  } finally { near.dispose(); far.dispose(); core.material.dispose(); }
});
