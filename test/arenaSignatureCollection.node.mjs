import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { ARENA_SIGNATURE_SETS, getArenaSignatureSet, buildArenaSignatureChair, arenaSignatureTableOptions } from '../webapp/src/games/shared/arenaSignatureCollection.js';
import { createMurlanStyleTable, TABLE_SHAPE_OPTIONS } from '../webapp/src/utils/murlanTable.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-5, `${actual} vs ${expected}`);
test('ten canonical original designs have distinct geometry recipes without prices or ownership', () => {
  assert.equal(ARENA_SIGNATURE_SETS.length, 10);
  assert.equal(new Set(ARENA_SIGNATURE_SETS.map(set => set.id)).size, 10);
  assert.equal(new Set(ARENA_SIGNATURE_SETS.map(set => [set.style, set.tailoring, set.shapeId, set.pedestalStyle].join(':'))).size, 10);
  assert.equal(ARENA_SIGNATURE_SETS[0].id, 'arena-signature-midnight');
  for (const set of ARENA_SIGNATURE_SETS) {
    assert.equal(getArenaSignatureSet(set.id), set);
    assert.equal('price' in set, false);
    assert.ok(set.thumbnail.startsWith('data:image/svg+xml'));
  }
  assert.equal(getArenaSignatureSet('corrupt'), null);
  assert.equal(buildArenaSignatureChair('corrupt'), null);
  assert.deepEqual(arenaSignatureTableOptions('corrupt'), {});
});

for (const set of ARENA_SIGNATURE_SETS) {
  test(set.label + ' preserves seated contact, board height and table ownership', () => {
    const dimensions = { width:.64, depth:.60, floorY:-.34, seatY:.17, backHeight:.52 };
    const built = buildArenaSignatureChair(set, dimensions);
    const chair = built.chairTemplate;
    assert.equal(chair.userData.arenaSignature, set.id);
    assert.equal(chair.userData.arenaChair.tailoring, set.tailoring);
    const box = new T.Box3().setFromObject(chair, true);
    near(box.min.y, dimensions.floorY);
    near(box.max.y, dimensions.seatY + dimensions.backHeight);
    const seat = new T.Raycaster(new T.Vector3(0, 1, 0), new T.Vector3(0,-1,0)).intersectObject(chair)[0];
    near(seat.point.y, dimensions.seatY);
    assert.ok(box.max.z < .316 && box.min.z > -.316);
    assert.equal(chair.children.length, 2);
    assert.ok(chair.children.every(mesh => mesh.geometry.index.count < 9000));
    const arena = new T.Group();
    const table = createMurlanStyleTable({
      arena, ...arenaSignatureTableOptions(set),
      // Each game remains authoritative about its existing playing contour.
      shapeOption:TABLE_SHAPE_OPTIONS[0], tableRadius:.78, tableHeight:.42, floorY:-.34,
      flushPlayingSurface:true, textures:false
    });
    near(table.surfaceY,.42);
    const outer = new T.Box3().setFromObject(table.group,true);
    near(outer.min.y,-.34);
    near(outer.max.y,.42);
    assert.equal(table.shapeId,'classicOctagon');
    assert.equal(table.group.userData.arenaPedestal.style,set.pedestalStyle);
    assert.equal(table.group.userData.arenaSignature,set.id);
    const plaque=table.group.getObjectByName('Pool Royale · TonPlaygram plaque');
    assert.equal(plaque?.userData.brandPlateStyle,'pool-royal');
    const board=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
    let retired=0;
    board.geometry.addEventListener('dispose',()=>retired++);
    table.group.add(board);
    table.dispose();
    assert.equal(retired,0);
    assert.equal(arena.children.length,0);
    board.geometry.dispose(); board.material.dispose();
    chair.traverse(mesh => {mesh.geometry?.dispose();mesh.material?.dispose();});
  });
}
