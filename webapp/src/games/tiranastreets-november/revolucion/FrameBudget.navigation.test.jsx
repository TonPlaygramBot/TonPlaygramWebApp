import { expect, test } from 'vitest';
import { streetResolution } from './frameBudget';

test('scenery-only rendering reduces resolution under sustained load and restores it on exit', () => {
  let width = 360, height = 800, ratio = .9;
  const sizes = [];
  const sample = streetResolution({
    getSize: out => out.set(width, height),
    getPixelRatio: () => ratio,
    setDrawingBufferSize: (w, h, dpr) => { sizes.push([w,h,dpr]); ratio = dpr; }
  });
  for (let i = 0; i < 120; i++) sample(1 / 60, true, 3);
  expect(sizes).toEqual([]);
  for (let i = 0; i < 120; i++) sample(1 / 20, true, 3);
  expect(ratio).toBeCloseTo(.81);
  const count = sizes.length;
  sample(0, true, 3);
  expect(sizes).toHaveLength(count);
  width = 430;
  height = 932;
  ratio = .9;
  sample(.03, true, 3);
  expect(sizes.at(-1)).toEqual([430,932,.81]);
  sample(.03, false, 3);
  expect(ratio).toBe(.9);
});
