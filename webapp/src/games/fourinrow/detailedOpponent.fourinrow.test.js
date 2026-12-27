import { configureTuriLoader } from '../shared/careerTuri.mjs';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { Box3, Group, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TURI_CHARACTER } from '../../config/playerCharacter.js';
import { createSeatedHumanModelLibrary } from '../chess/seatedHumanModel.js';
import { tipPosition } from '../chess/anatomicalHand.ts';
import { listArenaCharacters } from '../../config/arenaCivilianCharacters.mjs';
import { allowFourOpponentDetail } from '../../utils/fourGraphicsPreference.mjs';
import { createFourOpponent } from './detailedOpponent.mjs';
import {
  advanceHumanPlacement,
  createFourInRowHuman,
  disposeFourInRowHuman,
  playerEyePosition,
  scheduleFourSeat,
  reserveCapacity,
  reservePosition,
  sampleHumanPlacement
} from './humanPresentation.ts';

const radius = 3.4 * 0.75 * 0.49 * 0.25 * 0.74 * 1.5 * 1.6 * 1.2 * 1.3;
const tableY = radius * 2.4 / 1.78 * 0.76;
const scale = 0.7 * 0.25 * 0.35 * 1.5 * 1.3;
const thickness = 0.15 * scale * 0.9;
const opponents = listArenaCharacters('fourinrowroyale', 'board-local-opponent');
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
  expect(opponents).toHaveLength(15);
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
async function exerciseSeat() {
  const parser = new GLTFLoader();
  const image = { width: 512, height: 512, close: vi.fn() };
  parser.register(() => ({ name: 'TEXTURES', loadTexture: async () => new Texture(image) }));
  const loadModel = vi.fn(fetcher);
  const rival = createFourOpponent({
    radius,
    tableY,
    fetcher: loadModel,
    parse: async (bytes) => (await parser.parseAsync(bytes, '')).scene
  });
  const actor = await rival.load(high);
  expect(actor?.seat).toBe('top');
  expect(actor.rig.saved.size).toBe(52);
  const id = actor.rig.characterId;
  expect(loadModel.mock.calls[0][0]).toBe(opponents.find(p => p.id === id).url);
  expect(await rival.load(high)).toBeNull();
  expect(loadModel).toHaveBeenCalledOnce();
  const materials = new Map();
  actor.actor.traverse(node => {
    if (node.isMesh) materials.set(node.material.name, node.material);
  });
  const skin = materials.get('Human.body');
  expect(skin.emissiveMap).toBe(skin.map);
  if (id === 'neutral-detail-female-v1') {
    expect(materials.get('Human.body')).toMatchObject({ transparent: false, depthWrite: true });
    expect(materials.get('Human.low-poly')).toMatchObject({ transparent: false, alphaTest: 0.5 });
    expect(materials.get('Human.ponytail01').transparent).toBe(true);
  }
  const arena = new Group();
  arena.position.y = 1.23;
  arena.add(actor.root);
  rival.markSeated();
  arena.updateMatrixWorld(true);
  const floor = new Box3().setFromObject(actor.actor, true).min.y - arena.position.y;
  expect(Math.abs(floor)).toBeLessThan(0.004);
  const feet = [actor.rig.leftFoot, actor.rig.rightFoot];
  const planted = feet.map((foot) => foot.getWorldPosition(new Vector3()));
  let worst = 0, worstTips = 0, drift = 0;
  const tracked = [actor.rig.rightForeArm, actor.rig.rightHand, actor.rig.head];
  let worstTransition = 0, worstStep = 0;
  let firstGrip;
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
      const hz = rows === 6 ? 30 : 60;
      const previous = tracked.map(bone => bone.getWorldPosition(new Vector3()));
      const position = new Vector3();
      for (let frame = 0; frame < hz * 3; frame++) {
        const outcome = advanceHumanPlacement(action, 1 / hz);
        tracked.forEach((bone, i) => {
          bone.getWorldPosition(position);
          const step = previous[i].distanceTo(position);
          // A different static solve on the first or last frame used to
          // displace the elbow by almost a third of the table radius.
          if (!frame || outcome.finished) worstTransition = Math.max(worstTransition, step);
          worstStep = Math.max(worstStep, step * hz / 60);
          previous[i].copy(position);
        });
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
          const target = arena.localToWorld(contact);
          worst = Math.max(worst, actual.distanceTo(target) / chipRadius);
          if (time <= 1.56) {
            const middle = tipPosition(actor.rig.rightThumb).lerp(tipPosition(actor.rig.rightIndex), 0.5);
            worstTips = Math.max(worstTips, middle.distanceTo(target) / chipRadius);
          }
          feet.forEach((foot, i) => {
            drift = Math.max(drift, foot.getWorldPosition(new Vector3()).distanceTo(planted[i]));
          });
        }
      }
      firstGrip ??= action.pinch;
      expect(action.pinch).toBe(firstGrip);
      expect(landed).toBe(1);
      expect(finished).toBe(true);
      mesh.removeFromParent();
    }
  }
  console.log({ id, floor, worstGripErrorInRadii: worst, worstTips, maxFootDrift: drift, worstTransition, worstStep });
  expect(worstTransition).toBeLessThan(radius * 0.035);
  expect(worstStep).toBeLessThan(radius * 0.105);
  expect(worstTips).toBeLessThan(0.05);
  expect(worst).toBeLessThan(0.05);
  expect(drift).toBeLessThan(0.001);
  // A changed thickness must trigger a fresh finger calibration.
  const resized = {
    actor, mesh: new Group(), token: 'ai', from: new Vector3(0, tableY, -radius / 2),
    columnTop: new Vector3(0, tableY + 0.5, 0), motionTime: 0,
    chipRadius: 0.02, chipThickness: thickness * 1.1
  };
  arena.add(resized.mesh);
  advanceHumanPlacement(resized, 1 / 30);
  expect(resized.pinch).toBeDefined();
  expect(resized.pinch).not.toBe(firstGrip);
  rival.dispose();
  rival.dispose();
  expect(actor.root.parent).toBeNull();
  expect(image.close).toHaveBeenCalledOnce();
  return id;
}

it('rotates one fitted opponent per table and holds the chip between real fingertips on both layouts', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const ids = [];
  for (let i = 0; i < opponents.length; i++) ids.push(await exerciseSeat());
  expect(new Set(ids)).toEqual(new Set(opponents.map(profile => profile.id)));
  const blocked = vi.fn(async () => new Response(null, { status: 404 }));
  for (let i = 0; i < 2; i++) {
    const rival = createFourOpponent({ radius, tableY, fetcher: blocked });
    expect(await rival.load(high)).toBeNull();
    rival.markSeated();
    rival.dispose();
  }
  const first = opponents.find(p => p.id === ids[0]).url;
  expect(blocked.mock.calls.map(([url]) => url)).toEqual([first, first]);
}, 300000);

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

it('keeps Turi gripping his chip across a resize and reuses the finger fit on the next turn', async () => {
  const parser = configureTuriLoader(new GLTFLoader());
  parser.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new Texture({ width: 512, height: 512 }) }));
  const library = createSeatedHumanModelLibrary({
    targetHeight: radius * 2.4,
    visualScaleMultiplier: 1,
    createLoader: () => ({
      setCrossOrigin() {},
      loadAsync: async path => parser.parseAsync(await (await fetcher(path)).arrayBuffer(), '')
    })
  });
  const template = await library.loadSeatedHumanTemplate(TURI_CHARACTER, null, 2);
  const actor = createFourInRowHuman(template, 'player', radius, tableY);
  expect(actor.rig.characterId).toBe('turi');
  const arena = new Group();
  arena.position.y = 1.23;
  arena.add(actor.root);
  const eye = playerEyePosition(actor, arena);
  const chipRadius = 0.02;
  let firstGrip;
  for (const index of [20, 19]) {
    const action = {
      actor, token: 'player', mesh: new Group(), motionTime: 0, chipRadius, chipThickness: thickness,
      from: reservePosition(index, 'player', 21, chipRadius, thickness * 1.16, tableY, radius),
      columnTop: new Vector3(0, tableY + 0.53, 0), target: new Vector3(0, tableY + 0.06, 0),
      elapsed: 0, phase: 'preview', previewDuration: 0, dropDuration: 0.5, bounceHeight: 0.01
    };
    arena.add(action.mesh);
    for (let frame = 0; frame < 66; frame++) advanceHumanPlacement(action, 1 / 60);
    firstGrip ??= action.pinch;
    expect(action.pinch).toBeDefined();
    expect(action.pinch).toBe(firstGrip);
    const fingers = [actor.rig.rightIndex, actor.rig.rightThumb];
    const before = fingers.map(finger => tipPosition(finger));
    const contact = new Vector3(0, thickness * 0.45, -chipRadius * 0.82);
    const mid = before[0].clone().lerp(before[1], 0.5);
    expect(mid.distanceTo(action.mesh.localToWorld(contact))).toBeLessThan(chipRadius * 0.05);
    expect(playerEyePosition(actor, arena).distanceTo(eye)).toBeLessThan(1e-6);
    fingers.forEach((finger, i) => expect(tipPosition(finger).distanceTo(before[i])).toBeLessThan(1e-6));
    expect(advanceHumanPlacement(action, 1.5).finished).toBe(true);
    action.mesh.removeFromParent();
  }
  disposeFourInRowHuman(actor);
  expect(actor.root.parent).toBeNull();
}, 30000);
