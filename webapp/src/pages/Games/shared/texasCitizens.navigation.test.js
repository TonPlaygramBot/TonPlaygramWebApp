import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Box3, Group, Object3D, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { it, expect, vi } from 'vitest';
import { createTexasOpponents, runTexasCharacterPoseAction } from './texasOpponents.js';
import { seatSurface, CARD_H, TABLE_RADIUS, holePosition, placeCard, updateTexasCardPeek } from './texasSurface.js';

it.each([[0,'male',3.0343], [.4,'female',3.0343], [.8,'athletic',3.0343], [.4,'female',TABLE_RADIUS + .95*.75*1.95*.5 + .065]])(
  'loads exactly one admitted opponent at draw %f (%s), checks grip, handoff and teardown',
  async (draw, model, radius) => {
    vi.stubGlobal('crypto', webcrypto);
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8);
    const parser = new GLTFLoader();
    // The actor, joints and weights come straight from the game's GLB.
    parser.register(() => ({name:'TEST_TEXTURES', loadTexture:async () => new Texture()}));
    const fetcher = vi.fn(async url => new Response(await readFile('public' + url)));
    const load = vi.fn();
    const renderer = {capabilities:{isWebGL2:true, maxTextureSize:8192}};
    const seatTop = .131625, base = .81 - seatTop * .85;
    const table = createTexasOpponents({
      load, themes:[{id:'fallback', model:'chess'}],
      layout:{targetHeight:1.31625*2.7*1.14, seatTop, floor:{x:.299, y:-base, z:.97}},
      detail:{localAi:true, defaultFit:true, renderer, leaseOptions:{
        random:() => draw, fetcher, parse: async bytes => (await parser.parseAsync(bytes, '')).scene
      }}
    });
    try {
      const group = new Group(), arena = new Group();
      const seat = {...seatSurface(1,2), index:1, group};
      group.position.copy(seat.forward).multiplyScalar(radius).setY(base);
      group.lookAt(0, base, 0);
      arena.add(group);
      seat.cardMeshes = [0,1].map(i => {
        const card = new Object3D();
        arena.add(card);
        placeCard(card, holePosition(seat,i), seat.forward);
        return card;
      });
      table.attachTexasDominoCharacterToSeat({index:0},0,renderer);
      table.attachTexasDominoCharacterToSeat(seat,1,renderer);
      const players = [{isHuman:true}, {isHuman:false}];
      table.setPlayers(players);
      await vi.waitUntil(() => group.children.length || load.mock.calls.length, {timeout:15000});
      expect(load).not.toHaveBeenCalled();
      const [actor] = group.children;
      expect(actor.name).toBe('Texas · neutral-detail-' + model + '-v1');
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
