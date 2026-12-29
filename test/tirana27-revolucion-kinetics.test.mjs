import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../webapp/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import { normalizePlayableHuman, humanoidBones } from '../webapp/src/games/tiranastreets-november/street-career/humanoidRig.mjs';
import { createArcadePose } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePose.ts';
import { contestFrame } from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';
import { startContact, resistRepeat } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';

async function skin(asset,profile) {
  const bytes = await readFile(new URL('../webapp/public/assets/tirana-streets/'+asset,import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new THREE.Texture()}));
  const {scene,animations} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const group = new THREE.Group(), parent = new THREE.Group();
  parent.add(group);
  parent.position.set(114,.2,-12);
  parent.rotation.y = -.73;
  const model = profile === 'turi' ? normalizePlayableHuman(scene) : scene;
  group.add(model);
  model.rotation.y = Math.PI;
  let panel;
  if (asset.includes('fnsh')) {
    panel = new THREE.Group();
    group.add(panel);
    panel.position.set(0,.97,-.33);
  }
  const rig = createArcadePose(group,model,profile,panel);
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(THREE.AnimationClip.findByName(animations,'Walk')).play();
  mixer.setTime(.42);
  parent.updateMatrixWorld(true);
  const bones = humanoidBones(model);
  const read = name => group.worldToLocal(bones.get(name).getWorldPosition(new THREE.Vector3()));
  return {bones, read, rig};
}

for (const [asset,profile] of [
  ['albanian-forces/glb/fnsh_officer.glb','police'],
  ['albanian-forces/glb/shqiponja_officer.glb','police'],
  ['players/turi.glb','turi'], ['living/city-civilian.glb','marcher']
]) test(asset+' · the flinch precedes the transfer and both leave the original gait intact',async()=>{
  const {bones,read,rig} = await skin(asset,profile);
  const start = [...bones.values()].map(b=>[b,b.quaternion.clone(),b.position.clone()]);
  const first = read('head'), foot = read('rightfoot');
  const jaw = bones.get('jaw'), initialJaw = jaw?.quaternion.clone();
  const state = {contactSpan:.4,reaction:.31,dx:.8,dz:.6};
  rig.arcade(state,false);
  const lean = read('head'), wrist = read('righthand');
  assert.ok(lean.distanceTo(first)>.08);
  assert.ok(read('rightfoot').distanceTo(foot)<.024);
  if (profile==='police') assert.ok(jaw.quaternion.angleTo(initialJaw)>.025);
  rig.arcade({...state,softContact:true},false);
  assert.ok(wrist.distanceTo(read('righthand'))>.07);
  assert.ok(read('head').distanceTo(first)<lean.distanceTo(first));
  rig.arcade(state,false);
  assert.ok(lean.distanceTo(read('head'))<1e-7);
  rig.arcade({...state,reaction:.11},false);
  assert.ok(read('head').distanceTo(lean)>.069);
  rig.arcade(state,true);
  assert.ok(read('head').distanceTo(first)<.04);
  if (jaw) assert.ok(jaw.quaternion.equals(initialJaw));
  rig.arcade(null,false);
  for (const [bone,q,p] of start) {
    assert.ok(bone.quaternion.equals(q),bone.name);
    assert.ok(bone.position.equals(p),bone.name);
  }
});

test('Turi and the owner sample one contest, with no accumulating drift or residual pose',async()=>{
  const c = startContact(0,{z:-5});
  Object.assign(c,{ownerId:5,risk:.74,resistance:.8,pressAge:resistRepeat,tug:0});
  const a = await skin('players/turi.glb','turi');
  const b = await skin('albanian-forces/glb/fnsh_officer.glb','police');
  const sample = calm => {
    a.rig.arcade({},calm,c);
    b.rig.arcade({reach:1},calm,c,5);
    return [a.read('righthand'),b.read('righthand')];
  };
  const rest = a.read('righthand');
  const hold = sample(false);
  c.tug = 1;
  const pull = sample(false);
  c.pressAge = resistRepeat*.5;
  assert.deepEqual(contestFrame({},c,'player',false),contestFrame({},c,'owner',false));
  assert.equal(contestFrame({},c,'player',false).press,1);
  const peak = sample(false);
  const reduced = sample(true);
  c.tug = c.resistance = c.pressAge = 0;
  const steady = sample(true);
  for (let i=0;i<2;i++) {
    assert.ok(pull[i].distanceTo(hold[i])>.065);
    assert.ok(pull[i].distanceTo(peak[i])<1e-7);
    assert.ok(reduced[i].distanceTo(steady[i])<1e-7);
  }
  Object.assign(c,{ownerId:-1,risk:0,releasedId:5,respite:.91});
  const free = sample(false);
  assert.ok(free[0].distanceTo(hold[0])>.12);
  c.respite = .18;
  assert.ok(sample(false)[0].distanceTo(rest)<1e-7);
});

test('Turi keeps a continuous hand pose on separation and settles at the arrest outcome',async()=>{
  const {rig,read}=await skin('players/turi.glb','turi');
  const contact=startContact(0,{z:-5});
  function sample(fields) {
    Object.assign(contact,fields);
    rig.arcade({},false,contact);
    return read('righthand');
  }
  const rest=sample({});
  const warning=sample({ownerId:5,risk:.15});
  const early=sample({ownerId:-1,risk:0,releasedId:5,respite:1});
  assert.ok(warning.distanceTo(early)<1e-6,'early separation cannot invent a full hold');
  sample({respite:0,releasedId:-1});
  const hold=sample({ownerId:5,risk:.74});
  const start=sample({ownerId:-1,risk:0,releasedId:5,respite:1});
  const next=sample({respite:.99});
  assert.ok(start.distanceTo(hold)<.035);
  assert.ok(start.distanceTo(next)<.035);
  assert.ok(sample({respite:.4}).distanceTo(rest)<1e-6);
  const final=sample({ownerId:5,risk:1,releasedId:-1,respite:0});
  assert.ok(final.y<hold.y-.1);
  assert.deepEqual(sample({}),final);
});
