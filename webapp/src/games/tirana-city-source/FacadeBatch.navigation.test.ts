import { expect, it, vi } from 'vitest';
import { BoxGeometry, BufferGeometry, PlaneGeometry, SphereGeometry } from 'three';
import { FacadeBatch } from './FacadeBatch';

function compare(batch: FacadeBatch, originals: BufferGeometry[]) {
  const result = batch.finish()!;
  const expanded = originals.map(g => g.index ? g.toNonIndexed() : g);
  try {
    expect(result.index).toBeNull();
    for (const key of ['position', 'normal', 'uv']) {
      const expected = expanded.flatMap(g => Array.from(g.getAttribute(key).array));
      const values = result.getAttribute(key).array;
      expect(values.length).toBe(expected.length);
      let maxError = 0;
      for (let i = 0; i < expected.length; i++) maxError = Math.max(maxError, Math.abs(values[i] - expected[i]));
      expect(maxError).toBe(0);
    }
  } finally {
    for (const g of new Set([...originals, ...expanded, result])) g.dispose();
  }
}

it('batches cladding, window fronts and solid balcony details without moving their vertices', () => {
  const batch = new FacadeBatch();
  const originals: BufferGeometry[] = [];
  for (const yaw of [-2.399, -Math.PI / 2, 0, 0.671, Math.PI]) {
    for (const depth of [0, 0.075, 0.72]) {
      const g = depth ? new BoxGeometry(1.31, 0.162, depth) : new PlaneGeometry(1.31, 0.162);
      originals.push(g.rotateY(yaw).translate(-2413.724, 27.31, 3234.13));
      batch.panel(-2413.724, 27.31, 3234.13, 1.31, 0.162, depth, yaw);
    }
  }
  compare(batch, originals);
});

it('keeps authored meshes in order between glazed panels and releases temporary geometry', () => {
  const batch = new FacadeBatch();
  const sphere = new SphereGeometry(0.33, 8, 4);
  const dispose = vi.spyOn(sphere, 'dispose');
  batch.panel(2, 3, 4, 1, 2, 0, .23);
  batch.add(sphere);
  batch.panel(5, 6, 7, 1, 2, 3, .7);
  expect(dispose).toHaveBeenCalledOnce();
  compare(batch, [
    new PlaneGeometry(1, 2).rotateY(.23).translate(2, 3, 4),
    sphere.clone(),
    new BoxGeometry(1, 2, 3).rotateY(.7).translate(5, 6, 7),
  ]);
});
