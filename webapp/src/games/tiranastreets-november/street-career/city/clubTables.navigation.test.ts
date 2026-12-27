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
    expect(bounds.min.y).toBeCloseTo(0.783, 3);
    expect(Math.hypot(bounds.max.x, bounds.max.z)).toBeLessThan(0.92);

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
