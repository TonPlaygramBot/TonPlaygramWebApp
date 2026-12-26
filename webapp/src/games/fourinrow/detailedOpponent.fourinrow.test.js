import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { Box3, Group, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { listArenaCharacters } from '../../config/arenaCivilianCharacters.mjs';
import { allowFourOpponentDetail } from '../../utils/fourGraphicsPreference.mjs';
import { createFourOpponent } from './detailedOpponent.mjs';
import {
  advanceHumanPlacement,
  scheduleFourSeat,
  reserveCapacity,
  reservePosition,
  sampleHumanPlacement
} from './humanPresentation.ts';

const radius = 3.4 * 0.75 * 0.49 * 0.25 * 0.74 * 1.5 * 1.6 * 1.2 * 1.3;
const tableY = 1.2 * 0.25 * 0.88 * 0.74 * 1.5 * 1.6 * 1.3;
const scale = 0.7 * 0.25 * 0.35 * 1.5 * 1.3;
const thickness = 0.15 * scale * 0.9;
const fetcher = async (path) => new Response(await readFile('public' + path));
const device = { deviceMemory: 8, hardwareConcurrency: 6, connection: { effectiveType: '4g' } };
const high = { solo: true, fps: 60, device };
afterEach(() => vi.unstubAllGlobals());

it('admits only a local high-detail rival on capable hardware', () => {
  expect(allowFourOpponentDetail(high)).toBe(true);
  for (const changes of [
    { solo: false },
    { fps: 50 },
    { device: {} },
    { device: { ...device, deviceMemory: 4 } },
    { device: { ...device, hardwareConcurrency: 4 } },
    { device: { ...device, connection: { effectiveType: '3g' } } },
    { device: { ...device, connection: { saveData: true } } }
  ]) {
    expect(allowFourOpponentDetail({ ...high, ...changes })).toBe(false);
  }
  expect(listArenaCharacters('fourinrowroyale', 'board-local-opponent').map((p) => p.id)).toEqual([
    'neutral-detail-male-v1'
  ]);
  expect(listArenaCharacters('fourinrowroyale', 'board-remote-opponent')).toEqual([]);
});

it('keeps the original seat on verification failure and cancels late decodes', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const parse = vi.fn();
  const bad = vi.fn(async (path) => {
    const bytes = await readFile('public' + path);
    bytes[99] ^= 1;
    return new Response(bytes);
  });
  const rival = createFourOpponent({ radius, tableY, fetcher: bad, parse });
  expect(await rival.load()).toBeNull();
  expect(await rival.load({ ...high, solo: false })).toBeNull();
  expect(bad).not.toHaveBeenCalled();
  expect(await rival.load(high)).toBeNull();
  expect(await rival.load(high)).toBeNull();
  expect(parse).not.toHaveBeenCalled();
  expect(bad).toHaveBeenCalledOnce();
  const model = new Group();
  const remove = vi.spyOn(model, 'removeFromParent');
  const late = createFourOpponent({
    radius,
    tableY,
    fetcher,
    parse: async () => {
      late.dispose();
      return model;
    }
  });
  expect(await late.load(high)).toBeNull();
  expect(remove).toHaveBeenCalledOnce();
}, 30000);

// The published GLB, bind manifest, model fitter and move solver are real.
// Only bitmap decoding is substituted in the headless geometry test.
it('plants the fitted feet and follows real chips from all stacks to every column', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const parser = new GLTFLoader();
  const image = { width: 512, height: 512, close: vi.fn() };
  parser.register(() => ({ name: 'TEXTURES', loadTexture: async () => new Texture(image) }));
  const rival = createFourOpponent({
    radius,
    tableY,
    fetcher,
    parse: async (bytes) => (await parser.parseAsync(bytes, '')).scene
  });
  const actor = await rival.load(high);
  expect(actor?.seat).toBe('top');
  expect(actor.rig.saved.size).toBe(52);
  expect(actor.rig.characterId).toBe('neutral-detail-male-v1');
  const arena = new Group();
  arena.position.y = 1.23;
  arena.add(actor.root);
  arena.updateMatrixWorld(true);
  const floor = new Box3().setFromObject(actor.actor, true).min.y - arena.position.y;
  expect(Math.abs(floor)).toBeLessThan(0.004);
  const feet = [actor.rig.leftFoot, actor.rig.rightFoot];
  const planted = feet.map((foot) => foot.getWorldPosition(new Vector3()));
  let worst = 0,
    drift = 0;
  for (const [rows, cols] of [
    [6, 7],
    [7, 8]
  ]) {
    const width = (1.08 + cols * 0.19) * scale * 1.9,
      height = (0.92 + rows * 0.2) * scale * 1.9;
    const chipRadius = Math.min(width / cols, height / rows) * 0.285;
    const top = tableY + 0.075 * scale + height + (height / rows) * 0.62;
    const capacity = reserveCapacity(rows, cols);
    for (let col = 0; col < cols; col++) {
      const index = [capacity - 1, Math.ceil(capacity / 3), 0][col % 3];
      const mesh = new Group();
      arena.add(mesh);
      const from = reservePosition(index, 'ai', capacity, chipRadius, thickness * 1.16, tableY, radius);
      const columnTop = new Vector3(((col + 0.5) * width) / cols - width / 2, top, 0);
      const action = {
        actor,
        mesh,
        token: 'ai',
        from,
        columnTop,
        target: columnTop.clone().add(new Vector3(0, -0.3, 0)),
        motionTime: 0,
        chipRadius,
        chipThickness: thickness,
        elapsed: 0,
        phase: 'preview',
        previewDuration: 0,
        dropDuration: 0.5,
        bounceHeight: 0.01
      };
      let landed = 0,
        finished = false;
      for (let frame = 0; frame < 70; frame++) {
        const outcome = advanceHumanPlacement(action, 1 / 30);
        landed += Number(outcome.landed);
        if (outcome.finished) {
          finished = true;
          break;
        }
        const time = action.motionTime;
        if (time < 0.52) expect(mesh.position.distanceTo(from)).toBeLessThan(1e-8);
        if (time >= 0.52 && time < 1.62) {
          const sample = sampleHumanPlacement(time, from, columnTop, chipRadius);
          const contact = new Vector3(0, thickness * 0.45, -chipRadius * 0.82)
            .applyAxisAngle(new Vector3(1, 0, 0), sample.angle)
            .add(sample.position);
          const actual = actor.rig.rightHand.localToWorld(action.pinch.anchor.clone());
          worst = Math.max(worst, actual.distanceTo(arena.localToWorld(contact)) / chipRadius);
          feet.forEach((foot, i) => {
            drift = Math.max(drift, foot.getWorldPosition(new Vector3()).distanceTo(planted[i]));
          });
        }
      }
      expect(landed).toBe(1);
      expect(finished).toBe(true);
      mesh.removeFromParent();
    }
  }
  console.log({ floor, worstGripErrorInRadii: worst, maxFootDrift: drift });
  expect(worst).toBeLessThan(0.05);
  expect(drift).toBeLessThan(0.001);
  rival.dispose();
  rival.dispose();
  expect(actor.root.parent).toBeNull();
  expect(image.close).toHaveBeenCalledOnce();
}, 120000);

it('retains both pending seat installs through withdrawal in either download order', () => {
  for (const order of [['detailed', 'base'], ['base', 'detailed']]) {
    const pending = { current: null };
    const installed = [];
    for (const seat of order) scheduleFourSeat(pending, 1, () => installed.push(seat));
    expect(installed).toEqual([]);
    pending.current();
    expect(installed).toEqual(order);
    pending.current = null;
    scheduleFourSeat(pending, 0, () => installed.push('instant'));
    expect(installed.at(-1)).toBe('instant');
    expect(pending.current).toBeNull();
  }
});
