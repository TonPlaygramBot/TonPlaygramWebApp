import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { Box3, Group, Mesh, MeshStandardMaterial, Object3D, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { attachSnakeSeatActor, computeDiceThrowLayout, SNAKE_SCENE_DIMENSIONS as sizes } from '../../components/SnakeBoard3D';
import { loadSeatedHumanTemplate } from '../../pages/Games/shared/seatedHumanActors.js';
import { createLudoDiceContact, createLudoDiceThrow, updateLudoDiceThrow } from '../../utils/ludoDiceMotion';
import { createSnakeDetailedOpponentLoader, prepareSnakeSeat, snakeOpponentPlan, fitSnakeDetailedOpponent, discardSnakeDetailedModel } from './detailedOpponent.mjs';
import { compactSeatedTextures, planSeatedDetails } from '../shared/seatedDetailBudget.mjs';

vi.hoisted(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,');
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (_x, _y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) })
  }, { get: (object, key) => object[key] ?? (() => {}) }));
});

it('keeps seat zero reserved and rejects short, duplicate or over-budget rosters', () => {
  const [a, b, c] = snakeOpponentPlan(3);
  expect([a.id, b.id, c.id]).toEqual(['neutral-detail-male-v1', 'neutral-detail-female-v1', 'neutral-detail-athletic-v1']);
  expect(snakeOpponentPlan(2)).toEqual([a,b]);
  for (const size of [0, 4, NaN, 2.5]) expect(snakeOpponentPlan(size)).toEqual([]);
  for (const invalid of [{...b, sha256:a.sha256}, {...b,url:a.url}, {...b,bytes:8500001}, {...b,decodedMipMiB:35}]) {
    expect(planSeatedDetails([a, invalid], 2)).toEqual([]);
  }
});

it('draws every admitted opponent for every AI seat without duplicates or profile substitution', async () => {
  const pool = snakeOpponentPlan(3);
  const draws = new Set();
  for (const first of [0, .4, .8]) for (const second of [0, .6]) {
    const random = [first, second];
    const seats = snakeOpponentPlan(3, () => random.shift());
    expect(new Set(seats)).toEqual(new Set(pool));
    draws.add(seats.map(p => p.id).join('/'));
    expect(snakeOpponentPlan(1, () => first)[0]).toBe(seats[0]);
  }
  expect(draws.size).toBe(6);
  const fetcher = vi.fn();
  const stale = createSnakeDetailedOpponentLoader({seat:1, profile:{...pool[1]}, fetcher});
  expect(await stale.load({manualHigh:true, solo:true, saver:false})).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});

// Only image decoding is stubbed. Use the exact published bytes, bind
// receipts, production seated adapter, board scale and die throw solver.
it.each([[2, 0], [2, .4], [2, .8], [3, 0], [3, .8], [4, 0], [4, .4], [4, .8]])(
  'keeps the calibrated %i-player roster grounded and in contact through the throw (draw %f)', async (players, draw) => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('createImageBitmap', async (_image, options) => ({
    width:options.resizeWidth, height:options.resizeHeight, close:vi.fn()
  }));
  const seats = snakeOpponentPlan(players-1, () => draw);
  const board = new Group();
  try {
    for (const [i, profile] of seats.entries()) {
      const seat = i + 1;
      const parser = new GLTFLoader();
      parser.register(() => ({name:'TEST_TEXTURES',loadTexture:async () => new Texture({width:512,height:512,close:vi.fn()})}));
      const loader = createSnakeDetailedOpponentLoader({
        seat, profile, fetcher:async path => new Response(await readFile('public'+path)),
        parse:async bytes => (await parser.parseAsync(bytes,'')).scene
      });
      const root = await loader.load({solo:true, manualHigh:true, saver:false});
      expect(root).toBeTruthy();
      await prepareSnakeSeat(root, profile, seats.length);
      const model = await loadSeatedHumanTemplate({
        option:profile, targetHeight:sizes.humanHeight, visualScaleMultiplier:sizes.humanScale,
        cacheTemplate:false, createLoader:()=>({loadAsync:async()=>({scene:root})})
      });
      const chair = new Group(), angle = Math.PI/2 - seat*2*Math.PI/players;
      chair.position.set(Math.cos(angle)*sizes.chairRadius, sizes.chairBaseHeight, Math.sin(angle)*sizes.chairRadius);
      chair.lookAt(0, sizes.chairBaseHeight, 0);
      const entry = attachSnakeSeatActor(model, chair, seat);
      expect(fitSnakeDetailedOpponent(entry)).toBe(true);
      entry.actor.updateMatrixWorld(true);
      const floor = new Box3().setFromObject(entry.actor,true).min.y;
      const die = new Object3D();
      board.add(die);
      const layout = computeDiceThrowLayout({root:board,seatAnchors:{[seat]:chair}},seat,1);
      die.position.copy(layout.startPositions[0]);
      const contact = createLudoDiceContact(entry.diceHand, die, sizes.diceSize);
      expect(contact.binding.pinch).toBeDefined();
      const action = createLudoDiceThrow(contact, die, layout.basePositions[0]);
      let error = 0;
      for (let t=0; t<=1040; t+=40) {
        entry.reset();
        updateLudoDiceThrow(action,t);
        if (t>=440) {
          const actual = entry.rig.rightHand.localToWorld(contact.anchor.clone());
          error = Math.max(error, actual.distanceTo(die.getWorldPosition(new Vector3())) / sizes.diceSize);
        }
      }
      expect(Math.abs(floor)).toBeLessThan(.004);
      expect(error).toBeLessThan(.015);
      entry.interaction.dispose();
      discardSnakeDetailedModel(entry.actor, root);
      loader.cancel();
    }
  } finally { vi.unstubAllGlobals(); }
}, 30000);

it('releases original bitmaps once, preserves shared maps and rejects unbounded images', async () => {
  const image = {width:1024,height:1024,close:vi.fn()};
  const output = {width:512,height:512,close:vi.fn()};
  const resize = vi.fn(async () => output);
  vi.stubGlobal('createImageBitmap',resize);
  const map = new Texture(image);
  const mesh = new Mesh(undefined,new MeshStandardMaterial({map,emissiveMap:map}));
  try {
    await compactSeatedTextures(mesh,3);
    expect(resize).toHaveBeenCalledTimes(1);
    expect(image.close).toHaveBeenCalledOnce();
    expect(map.image).toBe(output);
    expect(mesh.material.emissiveMap).toBe(map);
    discardSnakeDetailedModel(mesh);
    expect(output.close).toHaveBeenCalledOnce();
    const huge = new Mesh(undefined,new MeshStandardMaterial({map:new Texture({width:8192,height:8192})}));
    await expect(compactSeatedTextures(huge,3)).rejects.toThrow('budget');
    expect(resize).toHaveBeenCalledTimes(1);
    discardSnakeDetailedModel(huge);
  } finally { vi.unstubAllGlobals(); }
});
