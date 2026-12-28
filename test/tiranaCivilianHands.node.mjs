import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { humanoidBones } from '../webapp/src/games/tiranastreets-november/street-career/humanoidRig.mjs';
import { NeutralDetailPose } from '../webapp/src/games/tiranastreets-november/street-career/neutralDetailPose.mjs';
import { NEUTRAL_DETAIL_PROFILES } from '../webapp/src/games/tiranastreets-november/street-career/neutralDetailRoster.mjs';

test('detailed pedestrians relax both hands, open the waving hand, preserve contacts and yield to action poses', async () => {
  const loader = new GLTFLoader().register(() => ({
    name: 'HEADLESS_TEXTURES', loadTexture: async () => new T.Texture()
  }));
  const n = { kind: 'civilian', health: 100, motion: 'walk' };
  for (const profile of NEUTRAL_DETAIL_PROFILES) {
    const bytes = readFileSync(new URL('../webapp/public' + profile.asset.url, import.meta.url));
    const {scene, animations} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    assert.ok(animations.every(clip => clip.tracks.every(track => !/hand(thumb|index|middle|ring|pinky)/i.test(track.name))));
    const root = new T.Group(), normalizer = new T.Group();
    root.add(normalizer);
    normalizer.add(scene);
    const bones = humanoidBones(scene);
    const pose = new NeutralDetailPose(root, normalizer, scene, bones, profile);
    const index = bones.get('righthandindex2'), other = bones.get('lefthandindex2');
    const wrist = bones.get('righthand');
    const rest = index.quaternion.clone(), restLeft = other.quaternion.clone();
    const palm = wrist.quaternion.clone(), origin = index.position.clone();
    const animation = { walkPhase: 0, walkBlend: 1, wave: 0 };
    pose.apply(n, 1, .05, animation);
    const walking = index.quaternion.clone();
    assert.ok(rest.angleTo(walking) > .08 && rest.angleTo(walking) < .35, profile.identity);
    assert.ok(restLeft.angleTo(other.quaternion) > .08);
    animation.walkPhase = .5;
    pose.apply(n, 1, .05, animation);
    assert.ok(index.quaternion.angleTo(walking) > .02);
    const pinky=bones.get('righthandpinky2');
    const beforeIndex=index.quaternion.clone(),beforePinky=pinky.quaternion.clone();
    animation.wave=.42;
    pose.apply(n,0,.05,animation);
    assert.ok(beforeIndex.angleTo(index.quaternion)>beforePinky.angleTo(pinky.quaternion));
    const midway=index.quaternion.clone();
    pose.apply(n,0,0,animation);
    assert.ok(midway.equals(index.quaternion));
    animation.wave = 1;
    pose.apply(n, 0, .05, animation);
    assert.ok(rest.angleTo(index.quaternion) < .04);
    assert.ok(restLeft.angleTo(other.quaternion) > .08);
    animation.calm = true;
    animation.wave = 0;
    pose.apply(n, 0, .05, animation);
    const paused = index.quaternion.clone();
    animation.walkPhase = 0;
    pose.apply(n, 0, .05, animation);
    assert.ok(index.quaternion.equals(paused));
    assert.ok(wrist.quaternion.equals(palm) && index.position.equals(origin));
    index.quaternion.copy(rest);
    for (const change of [{health:0}, {anim:'hit'}, {weapon:'held'}, {motion:'cycle'}]) {
      pose.apply({...n,...change}, 1, 1/60, animation);
      assert.ok(index.quaternion.equals(rest));
    }
  }
});
