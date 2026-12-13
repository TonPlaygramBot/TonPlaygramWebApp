import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { buildArenaChair, arenaChairStyle } from '../webapp/src/games/shared/arenaFurniture.js';
import { createMurlanStyleTable, TABLE_SHAPE_OPTIONS, applyTableMaterials } from '../webapp/src/utils/murlanTable.js';
import { fitCheckersTable } from '../webapp/src/games/checkers/checkersTableFit.ts';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, String(a) + ' differs from ' + b);
const bounds = (group) => new THREE.Box3().setFromObject(group, true);
const down = new THREE.Vector3(0, -1, 0);

for (const [id, style] of [
  ['ruby', 'club'],
  ['teal', 'studio'],
  ['amber', 'classic']
]) {
  test(id + ' has a grounded, forward-facing ' + style + ' seat with two draw calls', () => {
    assert.equal(arenaChairStyle(id), style);
    const { chairTemplate: chair, materials } = buildArenaChair({
      style,
      width: 0.71,
      depth: 0.54,
      floorY: -0.398,
      seatY: 0.137,
      backHeight: 0.44,
      seatColor: '#a32242',
      legColor: '#135135'
    });
    const box = bounds(chair);
    near(box.min.y, -0.398);
    near(box.max.y, 0.577);
    assert.ok(box.max.x < 0.356 && box.min.x > -0.356 && box.max.z < 0.271 && box.min.z > -0.271);
    const cushion = new THREE.Raycaster(new THREE.Vector3(0, 1, 0), down).intersectObject(chair)[0];
    near(cushion.point.y, 0.137);
    const back = new THREE.Raycaster(new THREE.Vector3(0, 0.4, 0), new THREE.Vector3(0, 0, -1)).intersectObject(
      chair
    )[0];
    assert.ok(back.point.z < -0.1);
    assert.equal(chair.children.length, 2);
    assert.equal(materials.seat.color.getHex(), 0xa32242);
    assert.equal(materials.leg.color.getHex(), 0x135135);
    for (const mesh of chair.children) {
      assert.ok(mesh.geometry.index.count < 7000);
      for (const a of Object.values(mesh.geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
    }
    const other = chair.clone();
    assert.equal(chair.children[0].geometry, other.children[0].geometry);
    other.rotation.y = Math.PI;
    assert.equal(chair.rotation.y, 0);
  });
}

const styles = { classicOctagon: 'fluted', grandOval: 'twin', diamondEdge: 'trestle', hexagonTable: 'spire' };
for (const shapeOption of TABLE_SHAPE_OPTIONS) {
  test(shapeOption.id + ' supports the board on its own contour and releases only owned meshes', () => {
    const arena = new THREE.Group();
    const options = {
      arena,
      shapeOption,
      floorY: -0.42,
      tableHeight: 0.34,
      tableRadius: 0.83,
      textures: false,
      flushPlayingSurface: true,
      rotationY: 0.36
    };
    const table = createMurlanStyleTable(options);
    const bare = createMurlanStyleTable({ ...options, includeBase: false });
    const box = bounds(table.group);
    near(box.min.y, -0.42);
    near(box.max.y, 0.34);
    near(table.surfaceY, 0.34);
    assert.equal(table.materials.rimWoodMat.polygonOffset, true);
    assert.equal(table.group.userData.arenaPedestal.style, styles[shapeOption.id]);
    assert.equal(table.group.children.length, bare.group.children.length + 2);
    for (let i = 0; i < 64; i++) {
      const v = new THREE.Vector3(Math.sin(i), 0, Math.cos(i));
      near(table.getOuterRadius(v), bare.getOuterRadius(v));
      near(table.getInnerRadius(v), bare.getInnerRadius(v));
    }
    const foot = table.group.getObjectByName('Apron, collars and feet');
    const points = foot.geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(points, i);
      v.y = 0;
      const r = v.length();
      v.applyQuaternion(table.group.quaternion).normalize();
      assert.ok(r <= table.getOuterRadius(v) + 0.0001, 'apron exceeds its tabletop');
    }
    applyTableMaterials(table.materials, { baseOption: { baseColor: '#383826', trimColor: '#ff8122' } });
    assert.equal(foot.material.color.getHex(), 0xff8122);
    const board = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    let boardRetired = 0,
      ownedRetired = 0;
    for (const child of table.group.children) child.geometry.addEventListener('dispose', () => ownedRetired++);
    board.geometry.addEventListener('dispose', () => boardRetired++);
    table.group.add(board);
    table.dispose();
    table.dispose();
    bare.dispose();
    assert.equal(ownedRetired, table.group.children.length - 1);
    assert.equal(boardRetired, 0);
    assert.equal(arena.children.length, 0);
  });
}

test('an imported checkers table sits on the same floor with an unchanged playing surface', () => {
  const model = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 1.1));
  model.position.set(1.2, 0.46, 1);
  fitCheckersTable(model, { tableId: 'CoffeeTable_01', surfaceY: 0.155, floorY: -0.443, imported: true });
  const box = bounds(model);
  near(box.min.y, -0.443);
  near(box.max.y, 0.155);
});
