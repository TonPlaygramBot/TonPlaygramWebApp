import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from '../webapp/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import {normalizePlayableHuman,humanoidBones} from '../webapp/src/games/tiranastreets-november/street-career/humanoidRig.mjs';
import {createArcadePose} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePose.ts';
import {arcadeGrip,fallPose} from '../webapp/src/games/tiranastreets-november/revolucion/arcadeGrip.mjs';
import {streetPose} from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';

const move = (kind,age) => ({kind,age,wind:.26,active:.18,follow:.15,recovery:.3,charge:.92});

test('held props and the simulated contact agree on the release frame', () => {
  for (const selected of ['chalk','ink','bloom','pad']) {
    const at = age => arcadeGrip({selected,action:move(selected,age)});
    const center = selected === 'pad' ? at(.35) : at(.26);
    if (selected === 'pad') assert.ok(Math.abs(center.forward-1.1)<1e-8);
    else for (const [key,value] of Object.entries(selected === 'ink' ? {right:.015,height:1.31,forward:.48} : {right:.26,height:1.23,forward:.48}))
      assert.ok(Math.abs(center[key]-value)<1e-8);
    assert.deepEqual(at(0),arcadeGrip({selected}));
    for (const key of Object.keys(center)) assert.ok(Math.abs(at(.89)[key]-at(0)[key])<1e-8);
  }
  assert.equal(fallPose(1.3),0);
  assert.equal(fallPose(.8),1);
  assert.equal(fallPose(0),0);
});

for (const [asset,profile] of [
  ['players/turi.glb','turi'], ['players/turi-b-hija-c99d2b79.glb','turi'],
  ['albanian-forces/glb/fnsh_officer.glb','police'],
  ['albanian-forces/glb/shqiponja_officer.glb','police'],
  ['living/city-civilian.glb','marcher']
]) test(asset+' can blend a contact into a moving rig and return to the same gait', async () => {
  const bytes = await readFile(new URL('../webapp/public/assets/tirana-streets/'+asset,import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
  const {scene,animations} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const root = new T.Group(), group = new T.Group();
  root.rotation.y = 1.23;
  root.position.set(330,1.4,2);
  root.add(group);
  const model = profile === 'turi' ? normalizePlayableHuman(scene) : scene;
  model.rotation.y = Math.PI;
  group.add(model);
  const panel = profile === 'police' ? new T.Group() : undefined;
  if (panel) {
    group.add(panel);
    panel.position.set(0,.97,-.33);
  }
  const pose = createArcadePose(group,model,profile,panel);
  const mixer = new T.AnimationMixer(model);
  mixer.clipAction(T.AnimationClip.findByName(animations,'Walk')).play();
  mixer.setTime(.42);
  group.rotation.y = -.57;
  root.updateMatrixWorld(true);
  const bones = humanoidBones(model);
  const read = name => group.worldToLocal(bones.get(name).getWorldPosition(new T.Vector3()));
  const before = [...bones.values()].map(bone => [bone,bone.position.clone(),bone.quaternion.clone()]);
  const start = read('head');
  for (const kind of ['chalk','ink','bloom','pad']) {
    for (const age of [0,.15,.26,.35,.55,.89]) {
      const state = {selected:kind,action:move(kind,age)};
      pose.arcade(state,false);
      const hand = read('righthand');
      assert.ok(hand.toArray().every(Number.isFinite));
      if (age === .26 && kind !== 'pad') {
        const g = arcadeGrip(state);
        const gap = hand.distanceTo(new T.Vector3(g.right,g.height,-g.forward));
        assert.ok(gap < .35,'release wrist gap '+gap);
      }
      pose.arcade(state,false);
      assert.ok(hand.distanceTo(read('righthand')) < 1e-8);
    }
  }
  pose.arcade({reaction:.2,dx:-1,dz:0},false);
  const left = read('head');
  pose.arcade({reaction:.2,dx:1,dz:0},false);
  assert.ok(read('head').x > left.x);
  pose.arcade({fall:.7},false);
  assert.ok(read('head').y < start.y - .44);
  if (profile === 'marcher') {
    for (const side of ['left','right']) {
      assert.ok(read(side+'ankletarget').distanceTo(read(side+'foot')) < .015,
        side+' shin must meet the independent shoe control');
    }
  }
  pose.arcade({fall:.7},true);
  assert.ok(Math.abs(read('head').y-start.y)<.01);
  pose.arcade({guard:1},false);
  pose.arcade({reach:.9},false);
  if (profile==='turi' || asset.endsWith('fnsh_officer.glb')) {
    const cue=streetPose();
    cue.active=true;
    for (const calm of [false,true]) {
      for (const beacon of [.13,.45,.9,1,.5,.09]) {
        cue.beacon=beacon;
        pose.arcade({},calm,undefined,profile==='turi'?-1:0,cue);
        const right=read('righthand');
        if (beacon===1 && profile==='turi') {
          const star=new T.Vector3(.37,1.12,-.54);
          assert.ok(right.distanceTo(star)<.18,'star rests on Turi’s palm '+right.toArray());
          assert.ok(right.y<star.y && right.z>star.z);
        }
        if (beacon===1 && panel) {
          const left=read('lefthand');
          assert.ok(left.y>start.y+.24 && right.y>start.y+.24,'both hands above head '+[left.y,right.y,start.y]);
          assert.ok(left.x<-.17 && right.x>.17,'hands frame the light');
          assert.ok(panel.position.y>=.58 && panel.position.y<.61);
        }
        pose.arcade({},calm,undefined,profile==='turi'?-1:0,cue);
        assert.ok(read('righthand').distanceTo(right)<1e-8,'paused hold is reentrant');
      }
    }
  }
  pose.arcade(null,false);
  for (const [bone,position,rotation] of before) {
    assert.ok(bone.position.equals(position),bone.name);
    assert.ok(bone.quaternion.equals(rotation),bone.name);
  }
  if (panel) assert.deepEqual(panel.position.toArray(),[0,.97,-.33]);
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
});
