import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../webapp/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import { normalizePlayableHuman, humanoidBones } from '../webapp/src/games/tiranastreets-november/street-career/humanoidRig.mjs';
import { createArcadePose } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePose.ts';
import { gripPoint, kits, novaPulses, pose } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { arcadeGrip, novaFrame } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeGrip.mjs';
import { pulseInterval } from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';

const beat = (pulses, fraction = 0) => ({
  ...kits.nova, kind:'nova', pulses, age:kits.nova.wind + (pulses-1+fraction)*pulseInterval
});

test('the festival stick follows pitch and releases each light from the same frame as the hands',()=>{
  const actor = {x:130,z:-55}, player = {...pose(1.18),selected:'nova'};
  for (const pitch of [-.94,-.045,.72]) {
    player.pitch = pitch;
    player.action = beat(1);
    const reduced = gripPoint(actor,player,true);
    const still = novaFrame(player,true);
    assert.ok(Math.abs(still.pitch-pitch)<.1);
    assert.ok(Math.abs(Math.hypot(still.right,still.height,still.forward)-1)<1e-8);
    for (let i=1;i<=novaPulses;i++) {
      player.action = beat(i,.28);
      const peak = gripPoint(actor,player);
      assert.ok(peak.y > reduced.y+.04);
      assert.deepEqual(gripPoint(actor,player,true),reduced);
      assert.deepEqual(novaFrame(player,true),still);
    }
  }
});

for (const skin of ['turi.glb','turi-b-hija-c99d2b79.glb']) {
  test(skin+' holds the five-star light with separated palms through a moving stride',async()=>{
    const bytes = await readFile(new URL('../webapp/public/assets/tirana-streets/players/'+skin,import.meta.url));
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new THREE.Texture()}));
    const {scene,animations} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
    const body = new THREE.Group(), model = normalizePlayableHuman(scene);
    model.rotation.y = Math.PI;
    body.add(model);
    body.rotation.y = -.53;
    const bones = humanoidBones(model), mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(THREE.AnimationClip.findByName(animations,'Walk')).play();
    const rig = createArcadePose(body,model,'turi');
    const wrist = side => body.worldToLocal(bones.get(side+'hand').getWorldPosition(new THREE.Vector3()));
    for (const pitch of [-.94,-.7,-.045,.45,.72]) for (const reduced of [false,true]) {
      for (const gait of [.12,.49,.72]) {
        mixer.setTime(gait);
        const before = wrist('left');
        const state = {selected:'nova',pitch,action:beat(3,.28)};
        rig.arcade(state,reduced);
        const grip = arcadeGrip(state,reduced);
        const center = new THREE.Vector3(grip.right,grip.height,-grip.forward);
        const frame = novaFrame(state,reduced);
        const axis = new THREE.Vector3(frame.right,frame.height,-frame.forward);
        const left = wrist('left').sub(center), right = wrist('right').sub(center);
        assert.ok(left.dot(axis) > .01 && right.dot(axis) < -.065,'front and back wrist bands');
        assert.ok(left.length()<.18 && right.length()<.185,'both wrists stay close');
        rig.arcade(state,reduced);
        assert.ok(left.distanceTo(wrist('left').sub(center))<1e-7);
        rig.restore();
        assert.ok(before.distanceTo(wrist('left'))<1e-7);
      }
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
  });
}
