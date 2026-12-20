import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const bundle = await build({
  stdin: {
    contents: "export {ludoTableFrame, parkLudoSideDisplay} from './ludoTabletopLayout'; export {snakeParkingBounds} from './snakeWeaponParking'; export * as THREE from 'three';",
    resolveDir: fileURLToPath(new URL('../webapp/src/utils', import.meta.url))
  },
  format: 'esm', platform: 'node', bundle: true, write: false
});
const { THREE, ludoTableFrame, parkLudoSideDisplay, snakeParkingBounds } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

for (const octagonal of [false, true]) {
  test('four Ludo side displays stay grounded, outside the board and clear of dice (' +
    (octagonal ? 'octagonal' : 'round') + ' tabletop)', () => {
    const scene = new THREE.Scene(), board = new THREE.Group();
    board.rotation.y = -Math.PI / 2;
    board.scale.setScalar(3.22 * .72 * .374);
    board.position.set(.025, .116, -.041);
    scene.add(board);
    const radius = 4.2 * .75 * .72 * .374 * .92 * .9;
    const table = {
      radius, surfaceY: .116,
      getOuterRadius(direction) {
        if (!octagonal) return radius;
        const theta = Math.atan2(direction.z, direction.x);
        return radius * Math.cos(Math.PI / 8) / Math.cos(theta - Math.round(theta * 4 / Math.PI) * Math.PI / 4);
      }
    };
    const frames = [0, 1, 2, 3].map(i => {
      const seat = new THREE.Object3D();
      seat.position.set(Math.sin(i * Math.PI / 2) * .84, .16, Math.cos(i * Math.PI / 2) * .84);
      scene.add(seat);
      return ludoTableFrame(board, seat, .5625);
    });
    const dicePositions = frames.map(({ center, right, outward }) =>
      center.clone().addScaledVector(right, .55).addScaledVector(outward, .40));
    const placed = [];
    for (const { frame, index } of frames.map((frame, index) => ({ frame, index }))) {
      const model = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(.22, .10, .18));
      mesh.position.set(.015, .055, -.026);
      model.add(mesh);
      model.position.copy(frame.center).addScaledVector(frame.outward, .32);
      model.rotation.y = Math.PI / 7 + index * Math.PI / 2;
      const authoredOrientation = model.quaternion.clone();
      assert.equal(parkLudoSideDisplay({ model, frame, table, obstacles: placed, dicePositions }), true);
      assert.ok(authoredOrientation.equals(model.quaternion));
      assert.ok(model.scale.x >= .45);
      const bounds = snakeParkingBounds(model);
      assert.ok(Math.abs(bounds.min.y - (table.surfaceY + .002)) < 1e-8);
      assert.equal(bounds.intersectsBox(frame.bounds.clone().expandByScalar(.011)), false);
      for (const x of [bounds.min.x,bounds.max.x]) for (const z of [bounds.min.z,bounds.max.z]) {
        const delta = new THREE.Vector3(x - frame.center.x, 0, z - frame.center.z);
        assert.ok(delta.length() <= table.getOuterRadius(delta.clone().normalize()) - .01199);
      }
      for (const point of dicePositions) assert.equal(bounds.intersectsBox(new THREE.Box3()
        .setFromCenterAndSize(point, new THREE.Vector3(.10, 1, .10))), false);
      for (const other of placed) assert.equal(bounds.intersectsBox(snakeParkingBounds(other)), false);
      placed.push(model);
    }
  });
}
