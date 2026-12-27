import { duelTableFit } from '../chess/duelTableFit.js';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { Box3, Group, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { listArenaCharacters } from '../../config/arenaCivilianCharacters.mjs';
import { tipPosition } from '../chess/anatomicalHand.ts';
import { CHECKER_PIECE_SURFACE_OFFSET_MULTIPLIER, createCheckerMesh, setCrowningProgress } from './checkerToken.js';
import { allowCheckersOpponentDetail, idleCheckersHuman, updateCheckersHumanMove } from './checkersHumanActors.ts';
import { createCheckersOpponent } from './detailedOpponent.mjs';

const scale = 0.48 * 0.68;
const model = 0.75 * scale;
const radius = 2.6 * model;
const tileSize = (8 * 4.2 + 6) * 0.049 * scale * 0.62 / 8;
const dimensions = {
  distance: radius + 0.56 * scale - 0.075,
  tableY: 0.63 * model + 0.15 * 0.09 * model * 1.02 * scale,
  floorY: -0.44 - 0.012 * model
};
dimensions.height = duelTableFit(dimensions.tableY, dimensions.floorY).playerHeight;
const opponents = listArenaCharacters('checkersbattleroyal', 'board-local-opponent');
const fetcher = async (path) => new Response(await readFile('public' + path));
afterEach(() => vi.unstubAllGlobals());

it('limits the detailed top seat to offline AI with sufficient render and network budget', () => {
  const device = { deviceMemory: 8, hardwareConcurrency: 6, connection: { effectiveType: '4g' } };
  expect(allowCheckersOpponentDetail('ai', 60, device)).toBe(true);
  expect(allowCheckersOpponentDetail('online', 60, device)).toBe(false);
  expect(allowCheckersOpponentDetail('ai', 30, device)).toBe(false);
  for (const limited of [
    {}, { ...device, deviceMemory: 4 }, { ...device, hardwareConcurrency: 4 },
    { ...device, connection: { saveData: true } }, { ...device, connection: { effectiveType: '3g' } }
  ]) expect(allowCheckersOpponentDetail('ai', 60, limited)).toBe(false);
  expect(opponents).toHaveLength(15);
  expect(listArenaCharacters('checkersbattleroyal', 'board-remote-opponent')).toEqual([]);
});

it('rejects altered bytes before decode and discards a decoded model after teardown', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const parse = vi.fn();
  const bad = vi.fn(async (path) => {
    const bytes = await readFile('public' + path);
    bytes[99] ^= 1;
    return new Response(bytes);
  });
  const invalid = createCheckersOpponent({ ...dimensions, fetcher: bad, parse });
  expect(await invalid.load()).toBeNull();
  expect(await invalid.load()).toBeNull();
  expect(bad).toHaveBeenCalledOnce();
  expect(parse).not.toHaveBeenCalled();

  const decoded = new Group();
  const remove = vi.spyOn(decoded, 'removeFromParent');
  const late = createCheckersOpponent({
    ...dimensions, fetcher,
    parse: async () => {
      late.dispose();
      return decoded;
    }
  });
  expect(await late.load()).toBeNull();
  expect(remove).toHaveBeenCalledOnce();
}, 30000);

it.each(opponents.map(({id}, index) => [id, (index + 0.5) / opponents.length]))(
  '%s holds men and kings through diagonal moves, jumps, promotion and withdrawal on both tile sizes', async (id, draw) => {
  vi.stubGlobal('crypto', webcrypto);
  // The actual GLB, bind data and skinned geometry are used. Only headless
  // bitmap decoding is substituted, with one shared image to test disposal.
  const loader = new GLTFLoader();
  const image = { width: 512, height: 512, close: vi.fn() };
  loader.register(() => ({ name: 'TEXTURES', loadTexture: async () => new Texture(image) }));
  const load = vi.fn(fetcher);
  const rival = createCheckersOpponent({
    ...dimensions, random: () => draw, fetcher: load, parse: async (bytes) => (await loader.parseAsync(bytes, '')).scene
  });
  const entry = await rival.load();
  expect(entry.seat).toBe('top');
  expect(entry.rig.characterId).toBe(id);
  expect(entry.rig.saved.size).toBe(52);
  expect(await rival.load()).toBeNull();
  expect(load).toHaveBeenCalledOnce();
  const scene = new Group();
  scene.position.y = 0.57;
  scene.add(entry.root);
  scene.updateMatrixWorld(true);
  const floor = new Box3().setFromObject(entry.actor, true).min.y - scene.position.y;
  expect(Math.abs(floor - dimensions.floorY)).toBeLessThan(0.002);
  const feet = [entry.rig.leftFoot, entry.rig.rightFoot];
  const planted = feet.map(foot => foot.getWorldPosition(new Vector3()));
  let previousGrip;
  for (const tile of [tileSize, tileSize * 1.14 / 1.44]) {
    const radius = tile * 0.368 * 0.92;
    const point = (r, c) => new Vector3(
      (c - 3.5) * tile, dimensions.tableY + 0.022 + tile * CHECKER_PIECE_SURFACE_OFFSET_MULTIPLIER,
      (r - 3.5) * tile
    );
    let grip, worst = 0, worstTips = 0, drift = 0;
    for (const [r, c, row, col] of [
      [0, 1, 1, 0], [2, 7, 3, 6], [3, 2, 5, 4], [5, 2, 7, 0], [6, 7, 7, 6], [7, 6, 5, 4]
    ]) {
      const mesh = createCheckerMesh({ tile, side: 'dark', king: row === 7 || r === 7, chipSet: { dark: 0x444444 } });
      scene.add(mesh);
      const action = { mesh, from: point(r, c), to: point(row, col), fromCell: { r, c }, toCell: { r: row, c: col } };
      if (row === 7) setCrowningProgress(mesh, 0);
      for (let tick = 0; tick <= 48; tick++) {
        const u = tick / 48;
        const frame = updateCheckersHumanMove(entry, action, u, tile);
        if (row === 7) setCrowningProgress(mesh, u);
        if (u <= 0.3) expect(mesh.position.distanceTo(action.from)).toBeLessThan(1e-8);
        if (u >= 0.82) expect(mesh.position.distanceTo(action.to)).toBeLessThan(1e-8);
        if (!frame.attached) continue;
        const contact = frame.position.clone();
        contact.y += action.gripHeight;
        scene.localToWorld(contact);
        const actual = entry.rig.rightHand.localToWorld(action.gripAnchorLocal.clone());
        const tips = tipPosition(entry.rig.rightThumb).lerp(tipPosition(entry.rig.rightIndex), 0.5);
        worst = Math.max(worst, actual.distanceTo(contact) / radius);
        worstTips = Math.max(worstTips, tips.distanceTo(contact) / radius);
        feet.forEach((foot, i) => {
          drift = Math.max(drift, foot.getWorldPosition(new Vector3()).distanceTo(planted[i]));
        });
      }
      grip ??= action.pinchPose;
      expect(action.pinchPose).toBe(grip);
      idleCheckersHuman(entry);
      mesh.removeFromParent();
    }
    expect(grip).toBeDefined();
    expect(grip).not.toBe(previousGrip);
    previousGrip = grip;
    expect(worst).toBeLessThan(0.06);
    expect(worstTips).toBeLessThan(0.06);
    expect(drift).toBeLessThan(0.001);
  }
  rival.dispose();
  rival.dispose();
  expect(entry.root.parent).toBeNull();
  expect(image.close).toHaveBeenCalledOnce();
}, 90000);
