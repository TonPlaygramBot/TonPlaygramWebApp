// @vitest-environment node
import * as T from 'three';
import { expect, it, vi } from 'vitest';
import { FINISHES, pointAt } from '../../../backgammon/layout.mjs';
import { createGame } from '../../../backgammon/rules.mjs';
import { loadGameFloor } from './gameFloor';

it('displays the Backgammon opening in five batches and releases it on departure', async () => {
  const controller = new AbortController();
  const floor = await loadGameFloor('backgammon', controller.signal, () => {});
  const release = vi.fn();
  try {
    const board = floor.root.getObjectByName('Backgammon opening')!;
    const batches = board.children as T.InstancedMesh[];
    expect(batches).toHaveLength(5);
    expect(batches.every(mesh => mesh.isInstancedMesh)).toBe(true);
    const bounds = new T.Box3().setFromObject(board);
    expect(bounds.min.y).toBeCloseTo(0.76, 3);
    expect(Math.hypot(bounds.max.x, bounds.max.z)).toBeLessThan(0.69);

    const rows = batches.filter(mesh => mesh.geometry.getAttribute('position').count === 3);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.count).toBe(12);
      expect(row.geometry.getAttribute('normal').getY(0)).toBeCloseTo(1);
    }
    const checkers = batches.find(mesh => mesh.count === 30)!;
    checkers.geometry.addEventListener('dispose', release);
    const position = new T.Vector3();
    const matrix = new T.Matrix4();
    const color = new T.Color();
    const points = Array(24).fill(0);
    for (let i = 0; i < checkers.count; i++) {
      checkers.getMatrixAt(i, matrix);
      position.setFromMatrixPosition(matrix);
      checkers.getColorAt(i, color);
      const owner = FINISHES.club.piece.indexOf('#' + color.getHexString());
      expect(owner).toBeGreaterThanOrEqual(0);
      const point = pointAt(0, position.x, position.z);
      points[point!] += owner === 0 ? 1 : -1;
    }
    expect(points).toEqual(createGame().points);
  } finally {
    controller.abort();
    floor.dispose();
  }
  expect(release).toHaveBeenCalledTimes(1);
  expect(floor.root.children).toHaveLength(0);
});

it.each([
  ['backgammon', 2],
  ['chessbattleroyal', 2],
  ['checkersbattleroyal', 2],
  ['fourinrowroyale', 2],
  ['ludobattleroyal', 4],
  ['oligarchs', 4],
  ['snake', 4],
  ['domino-royal', 4]
] as const)('keeps the %s display on cloth and chairs within the club station', async (slug, count) => {
  const controller = new AbortController();
  const floor = await loadGameFloor(slug, controller.signal, () => {});
  try {
    floor.root.updateMatrixWorld(true);
    const chairs = floor.root.getObjectsByProperty('name', 'Arena chair · club');
    expect(chairs).toHaveLength(count);
    const felt = floor.root.children.flatMap(o => o.children)
      .find(o => (o as T.Mesh).geometry?.type === 'ShapeGeometry')!;
    const top = felt.parent!.children.filter(o => (o as T.Mesh).geometry?.type === 'ExtrudeGeometry');
    const rail = top.reduce((box, mesh) => box.expandByObject(mesh, true), new T.Box3());
    expect(rail.max.y).toBeCloseTo(0.76, 4);
    const board = floor.root.children.find(o => o !== felt.parent && !o.userData.arenaChair)!;
    const area = new T.Box3().setFromObject(board);
    expect(area.min.y).toBeCloseTo(rail.max.y, 4);
    const ray = new T.Raycaster();
    for (const x of [area.min.x, area.max.x])
      for (const z of [area.min.z, area.max.z]) {
        ray.set(new T.Vector3(x, 2, z), new T.Vector3(0, -1, 0));
        expect(ray.intersectObject(felt, false).length).toBeGreaterThan(0);
      }
    for (const chair of chairs) {
      const b = new T.Box3().setFromObject(chair, true);
      expect(b.min.y).toBeCloseTo(0, 4);
      expect(b.max.y).toBeCloseTo(0.94, 4);
      expect(Math.max(-b.min.x, b.max.x)).toBeLessThan(floor.width / 2);
      expect(Math.max(-b.min.z, b.max.z)).toBeLessThan(floor.depth / 2);
      const axis = Math.abs(chair.position.x) > Math.abs(chair.position.z) ? 'x' : 'z';
      const gap = chair.position[axis] > 0 ? b.min[axis] - rail.max[axis] : rail.min[axis] - b.max[axis];
      expect(gap).toBeGreaterThan(0.03);
      expect(gap).toBeLessThan(0.06);
    }
  } finally {
    controller.abort();
    floor.dispose();
  }
});
