// @vitest-environment node
import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TuriKartDriver } from './TuriKartDriver';
import { driverPose } from './driverPose.mjs';
import { humanoidPalmPoint } from '../tiranastreets/street-career/humanoidHands.mjs';
import { ARENA_CIVILIAN_CHARACTERS } from '../../config/arenaCivilianCharacters.mjs';
import { loadLocalRivals } from '../shared/localRivals.mjs';

it('keeps each of the fifteen local opponents on the wheel and pedals through turns', async () => {
  const loader = new GLTFLoader();
  loader.register(() => ({name:'HEADLESS_TEXTURES', loadTexture:async () => new T.Texture()}));
  const fitScale = 1;
  for (const [i, profile] of ARENA_CIVILIAN_CHARACTERS.entries()) {
    const lease = loadLocalRivals('kartroyale', ['opponent'], {
      device: { deviceMemory:8, hardwareConcurrency:8 },
      random: () => (i + .5) / ARENA_CIVILIAN_CHARACTERS.length,
      fetcher: async (url:string) => new Response(readFileSync(new URL('../../../public'+url, import.meta.url))),
      parse: async (bytes:ArrayBuffer) => (await loader.parseAsync(bytes, '')).scene
    })!;
    await lease.ready;
    const actor = lease.take('opponent')!;
    expect(actor?.profile.id).toBe(profile.id);
    const driver = new TuriKartDriver(actor.root, '#ffffff'), hull = new T.Group();
    hull.add(driver.root);
    expect(driver.root.userData.characterId).toBe(profile.id);
    for (const yaw of [0, 1.2, -2])
      for (const steer of [-1, 0, 1]) {
        hull.position.set(12, 2, -3);
        hull.rotation.set(0.1, yaw, 0.08);
        const racer = {
          steering: steer,
          acceleration: 8,
          yawRate: 1.2,
          speed: 30,
          throttle: 1,
          braking: false
        } as any;
        driver.update(racer, 3, false, false);
        hull.updateMatrixWorld(true);
        const pose = driverPose(steer, 8, 1.2, 30, 3, false, { throttle: 1 });
        for (const [side, key] of [
          ['left', 'l'],
          ['right', 'r']
        ] as const) {
          expect(
            humanoidPalmPoint(driver.bones, side).distanceTo(
              driver.root.localToWorld(new T.Vector3(...pose.arms[key].hand).multiplyScalar(fitScale))
            )
          ).toBeLessThan(0.012);
          expect(
            driver.bones
              .get(side + 'foot')!
              .getWorldPosition(new T.Vector3())
              .distanceTo(
                driver.root.localToWorld(new T.Vector3(...pose.legs[key].ankle).multiplyScalar(fitScale))
              )
          ).toBeLessThan(0.012);
        }
      }
    driver.dispose();
    lease.dispose();
  }
}, 120_000);
