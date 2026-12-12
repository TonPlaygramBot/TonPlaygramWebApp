import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from '../webapp/node_modules/three/examples/jsm/utils/SkeletonUtils.js';
import { createDynamicCast } from '../webapp/src/games/tiranastreets-november/revolucion/dynamicCast.ts';
import { preset, startSession } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';

// Decode the actual skins, inverse binds and walk tracks. Omit image decoding
// and the other street props so this test runs without a browser or GPU.
async function source(path) {
  const bytes = await readFile(new URL('../webapp/public/assets/tirana-streets/' + path, import.meta.url));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'HEADLESS_TEXTURES', loadTexture: async () => new T.Texture() }));
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  const walk = T.AnimationClip.findByName(gltf.animations, 'Walk');
  return (unit, seed) => {
    const rig = clone(gltf.scene), group = new T.Group();
    const frame = new T.Group();
    group.name = unit;
    group.add(frame);
    frame.add(rig);
    if (unit === 'civilian') {
      let skin;
      rig.traverse(child => { if (child.isSkinnedMesh) skin ??= child; });
      skin.name = 'Marcher';
    } else if (unit === 'fnsh') {
      const panel = new T.Group();
      panel.name = 'FNSH shield';
      panel.add(new T.Mesh(new T.PlaneGeometry()));
      group.add(panel);
    }
    const mixer = new T.AnimationMixer(rig);
    mixer.clipAction(walk).play();
    return {
      group, ...(seed == null ? {} : {seed}), walkDuration: walk.duration,
      animate(time) { unit === 'civilian' ? mixer.setTime(time) : mixer.update(time); }
    };
  };
}

test('crowd uses a bounded pose atlas, camera culling and borrowed rigs across retries', async () => {
  const citizen = await source('living/operator.glb');
  const officer = await source('albanian-forces/glb/fnsh_officer.glb');
  const officers = ['fnsh','fnsh','shqiponjat','operacionalja'].map(unit => officer(unit));
  const people = Array.from({length:8}, (_,i) => citizen('civilian', i+5));
  const originals = people.map(p => p.group.getObjectByName('Marcher').material);
  const scene = new T.Group();
  for (const person of [...officers,...people]) scene.add(person.group);
  const owned = scene.children.length;
  const cast = createDynamicCast(scene,people,officers);
  const camera = new T.PerspectiveCamera(61,.45,.01,260);
  camera.position.set(0,32,-9);
  const march = {elapsed:0,player:{x:0,z:-14,vx:0,vz:0}};
  for (const requested of [30,60,100,200]) {
    march.session = startSession({...preset('sandbox'),count:requested});
    // Retired session sizes normalize to the supported mobile ceiling.
    const count = Math.min(100,requested);
    assert.equal(march.session.crowd.agents.length,count);
    cast.draw(march,camera,1/60,0,false);
    const bodies = scene.children.filter(o => o.isInstancedMesh && o.morphTexture);
    assert.equal(bodies.length,11);
    assert.equal(bodies.reduce((sum,b) => sum+b.count,0),count);
    assert.equal(cast.shadows.length,count);
    for (const mesh of bodies) {
      assert.equal(mesh.instanceMatrix.count,100);
      const poses = mesh.geometry.morphAttributes.position;
      assert.equal(poses.length,5);
      assert.ok(poses.every(p => p.count === mesh.geometry.attributes.position.count));
      assert.ok(poses[0].array.some((v,i) => v !== poses[1].array[i]));
      assert.ok(mesh.morphTexture.image.data.every(Number.isFinite));
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
    }
  }
  camera.position.set(0,1.62,-24);
  march.session.camera.kind = 'first';
  cast.draw(march,camera,1/30,0,false,new T.Vector3(0,1.6,-25));
  assert.equal(cast.shadows.length,0);
  assert.ok(officers.every(o => !o.group.visible));
  // Place an officer in Turi's sightline. Only the borrowed material
  // changes. The simulation and the shared source uniforms stay untouched.
  camera.position.set(0,1.6,-14);
  const nearest = march.session.crowd.agents[0];
  for (const a of march.session.crowd.agents) a.x = 7;
  Object.assign(nearest,{x:0,z:-14.76});
  nearest.duel={ action:{kind:'pad',variant:'press',age:.42,wind:.32}, facing:.48 };
  const shared = officers[0].group.getObjectByName('FNSH shield').children[0];
  const material = shared.material;
  cast.draw(march,camera,1/30,0,false,new T.Vector3(0,1.6,-15));
  assert.equal(nearest.z,-14.76);
  assert.ok(Math.cos(officers[0].group.rotation.y+.48)>1-1e-8);
  assert.equal(officers[0].group.position.z,nearest.z,'first borrowed officer is a regular NPC');
  nearest.duel=undefined;
  assert.ok(shared.material.opacity < .5);
  assert.equal(material.opacity,1);
  let released = false;
  shared.material.addEventListener('dispose', () => { released = true; });
  // Marchers are Turi's allies. Preserve the longer fade corridor for a
  // placard carrier without making an officer at that distance invisible.
  nearest.x = 7;
  const ally = march.session.crowd.agents.find(a=>a.faction==='marcher');
  Object.assign(ally,{x:0,z:-15.15});
  cast.draw(march,camera,1/30,0,false,new T.Vector3(0,1.6,-15));
  const nearby = people.find(p=>p.group.visible && p.group.position.x===0);
  assert.ok(nearby.group.getObjectByName('Marcher').material.opacity < .5);
  assert.equal(shared.material,material);
  nearest.x = 0;
  for (const a of march.session.crowd.agents) Object.assign(a,{state:'stumble',stateTime:.45});
  march.session.camera.kind = 'follow';
  march.session.guard = true;
  march.session.weather = 'rain';
  cast.draw(march,camera,1/30,0,false);
  scene.updateMatrixWorld(true);
  assert.ok(officers[0].group.visible);
  assert.ok(cast.wet.includes(officers[0].group));
  assert.ok(cast.wet.every(group => group.visible));
  scene.traverse(o => assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
  cast.draw(march,camera,1/30,0,true);
  for (const actor of [...people,...officers]) assert.equal(actor.group.children[0].position.y,0);
  const resources = new Set();
  for (const mesh of scene.children.filter(o => o.isInstancedMesh)) {
    resources.add(mesh);
    if (mesh.morphTexture) {
      resources.add(mesh.morphTexture);
      resources.add(mesh.geometry);
      resources.add(mesh.material);
    }
  }
  const pending = new Set(resources);
  for (const resource of resources) resource.addEventListener('dispose', () => pending.delete(resource));
  cast.reset();
  assert.equal(cast.wet.length,0);
  assert.equal(cast.shadows.length,0);
  for (const [i,person] of people.entries()) assert.equal(person.group.getObjectByName('Marcher').material,originals[i]);
  cast.dispose();
  assert.equal(shared.material,material);
  assert.equal(released,true);
  assert.equal(scene.children.length,owned);
  assert.equal(pending.size,0);
});
