import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Box3, Group, Object3D, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { it, expect, vi } from 'vitest';
import { createTexasOpponents, runTexasCharacterPoseAction } from './texasOpponents.js';
import {
  seatSurface, CARD_H, TABLE_RADIUS, holePosition, placeCard, updateTexasCardPeek,
  TEXAS_CHIP_TIMING, TEXAS_FOLD_TIMING
} from './texasSurface.js';
import { texasChipHandTouchPoint, texasCheckTouchPoint, texasFoldTouchPoint } from './texasSeatAssets.js';
import { listArenaCharacters } from '../../../config/arenaCivilianCharacters.mjs';

const opponents = listArenaCharacters('texasholdem', 'board-local-opponent');
const radii = [3.0343, TABLE_RADIUS + .95*.75*1.95*.5 + .065];

const cases = opponents.flatMap(({id}, i) => radii.map(radius => [(i + .5) / opponents.length, id, radius, 2]));
for (let count = 3; count <= 8; ++count) {
  const i = opponents.findIndex(p => p.id === 'neutral-detail-sportbob-v1');
  cases.push([(i + .5) / opponents.length, opponents[i].id, radii[1], count]);
}

it.each(cases)(
  'loads one opponent at draw %f (%s, radius %f, %i seats), checks grip, handoff and teardown',
  async (draw, id, radius, count) => {
    vi.stubGlobal('crypto', webcrypto);
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8);
    const parser = new GLTFLoader();
    // The actor, joints and weights come straight from the game's GLB.
    parser.register(() => ({name:'TEST_TEXTURES', loadTexture:async () => new Texture()}));
    const fetcher = vi.fn(async url => new Response(await readFile('public' + url)));
    const load = vi.fn(async url => {
      const bytes = await new Response(await readFile('public' + url)).arrayBuffer();
      return (await parser.parseAsync(bytes, '')).scene;
    });
    const renderer = {capabilities:{isWebGL2:true, maxTextureSize:8192}};
    const seatTop = .131625, base = .81 - seatTop * .85;
    const table = createTexasOpponents({
      load, themes:Array.from({length:count-1}, (_, i) => ({
        id:'board-' + i, model:'chess', build:1, preserveMaterials:true
      })),
      layout:{targetHeight:1.31625*2.7*1.14, seatTop, lower:-1.2, inward:.08, floor:{x:.299, y:-base, z:.97}},
      detail:{localAi:true, defaultFit:true, renderer, leaseOptions:{
        random:() => draw, fetcher, parse: async bytes => (await parser.parseAsync(bytes, '')).scene
      }}
    });
    try {
      const arena = new Group();
      const seats = Array.from({length:count}, (_, index) => {
        const group = new Group();
        const seat = {...seatSurface(index, count), index, group};
        group.position.copy(seat.forward).multiplyScalar(radius).setY(base);
        group.lookAt(0, base, 0);
        arena.add(group);
        table.attachTexasDominoCharacterToSeat(seat, index, renderer);
        return seat;
      });
      const seat = seats[Math.floor(count / 2)];
      const { group } = seat;
      seat.cardMeshes = [0,1].map(i => {
        const card = new Object3D();
        arena.add(card);
        placeCard(card, holePosition(seat,i), seat.forward);
        return card;
      });
      const players = seats.map(({index}) => ({isHuman:index === 0}));
      table.setPlayers(players);
      await vi.waitUntil(() => seats.slice(1).every(s => s.group.children.length), {timeout:15000});
      expect(load).toHaveBeenCalledTimes(count > 2 ? 1 : 0);
      expect(seats[0].group.children).toHaveLength(0);
      expect(seats.filter(s => s.group.children[0]?.userData.citizenContact)).toEqual([seat]);
      const [actor] = group.children;
      expect(actor.name).toBe('Texas · ' + id);
      expect(actor.userData.citizenContact).toBe(true);
      arena.updateMatrixWorld(true);
      const bounds = new Box3().setFromObject(actor,true);
      expect(Math.abs(bounds.min.y)).toBeLessThan(.035);
      expect(bounds.max.y).toBeLessThan(3.1);
      const fingers = ['right','left'].map(side => actor.getObjectByName('Measured citizen '+side+'handindex4'));
      runTexasCharacterPoseAction(seat,'CARDS');
      for (const age of [0, 220, 466, 584, 800, 1100]) {
        const now = seat.pokerActionAt + age;
        updateTexasCardPeek(seat,now,false);
        table.update(now,false);
        for (const [i,finger] of fingers.entries()) {
          const actual = finger.getWorldPosition(new Vector3());
          expect(Number.isFinite(actual.y)).toBe(true);
          if (age === 466 || age === 584) {
            const edge = seat.cardMeshes[i].localToWorld(new Vector3(0,-CARD_H/2+.025,0));
            expect(actual.distanceTo(edge)).toBeLessThan(.025);
          }
        }
      }
      for (const [action, age, target] of [
        ['FOLD', TEXAS_FOLD_TIMING.contact, texasFoldTouchPoint(seat)],
        ['CHECK', 170, texasCheckTouchPoint(seat)],
        ['CHIP', TEXAS_CHIP_TIMING.pickup, texasChipHandTouchPoint(seat, TEXAS_CHIP_TIMING.pickup)],
        ['CHIP', TEXAS_CHIP_TIMING.release, texasChipHandTouchPoint(seat, TEXAS_CHIP_TIMING.release)]
      ]) {
        runTexasCharacterPoseAction(seat, action);
        table.update(seat.pokerActionAt + age, false);
        expect(fingers[0].getWorldPosition(new Vector3()).distanceTo(target), action + ' ' + age).toBeLessThan(.025);
      }
      table.setPlayers(players);
      table.refit();
      expect(group.children).toEqual([actor]);
      expect(fetcher).toHaveBeenCalledTimes(1);
      table.dispose();
      expect(group.children.length).toBe(0);
    } finally {
      table.dispose();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  }, 30000);
