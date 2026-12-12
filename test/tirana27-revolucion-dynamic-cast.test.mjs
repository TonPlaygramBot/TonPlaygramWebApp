import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from '../webapp/node_modules/three/examples/jsm/utils/SkeletonUtils.js';
import { createArcadePose } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePose.ts';
import { kits, pose } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { arcadeGrip } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeGrip.mjs';
import { ensembleYaw, panelFrame } from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';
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

const action = (kind, fraction=1) => ({
  kind, ...kits[kind], age:kits[kind].wind*fraction, charge:.58, group:true
});

function attachRig(actor, kind) {
  const { group } = actor;
  const model = group.children[0].children[0];
  model.rotation.y = Math.PI;
  const layer = createArcadePose(group,model,kind,group.getObjectByName('FNSH shield'));
  const base = actor.animate;
  actor.arcade = layer.arcade;
  actor.animate = time => { layer.restore(); base(time); };
  return name => group.worldToLocal(model.getObjectByName(name).getWorldPosition(new T.Vector3()));
}

test('a group performer keeps the release in hand, including after a pooled pose change', async () => {
  const make = await source('living/operator.glb');
  const actor = make('civilian',3), { group } = actor;
  const street = new T.Group();
  street.position.set(465,1.4,-308);
  street.rotation.y = -.95;
  street.add(group);
  group.children[0].scale.set(1.07,.946,1.07);
  group.rotation.y = 1.14;
  const read = attachRig(actor,'marcher');
  actor.animate(.8,0,0);
  const gait = read('WristR'), toe = read('FootR');
  const knuckle = group.getObjectByName('Index3R'), rest = knuckle.quaternion.clone();
  for (const kind of ['chalk','bloom','ink','nova','flare']) {
    const frame = {action:action(kind)};
    actor.arcade(frame,false);
    const {right,height,forward} = arcadeGrip(frame);
    const hand = read('WristR');
    assert.ok(hand.distanceTo(new T.Vector3(right,height,-forward)) < .31,kind+' at release');
    assert.ok(!knuckle.quaternion.equals(rest),kind+' finger flex');
    assert.ok(read('FootR').distanceTo(toe)<.005,kind+' planted shoe');
    actor.arcade(frame,false);
    assert.ok(hand.distanceTo(read('WristR'))<1e-7,kind+' repeat clock');
    actor.arcade(null,false);
    assert.ok(read('WristR').distanceTo(gait)<1e-7);
    assert.ok(knuckle.quaternion.equals(rest));
  }
  const a={yaw:Math.PI-.05,duel:{facing:Math.PI-.05,action:action('nova',.32)}};
  assert.ok(Math.abs(ensembleYaw(a)-Math.PI)<.05,'the shortest turn crosses the yaw seam');
  a.duel.action=action('nova');
  assert.ok(Math.cos(ensembleYaw(a)+a.duel.facing)>.999999);
});

test('panel reaction follows the contact clock with no added lift or reduced-motion shake',async()=>{
  const make = await source('albanian-forces/glb/fnsh_officer.glb');
  const actor=make('fnsh');
  const read=attachRig(actor,'police');
  const shield=actor.group.getObjectByName('FNSH shield');
  shield.position.set(0,.97,-.34);
  const original=shield.position.clone();
  actor.animate(.2,0);
  for (const guard of [.12,.199,.201,.65,1]) {
    actor.arcade({guard,panelDown:guard<=.2},false);
    assert.ok(Math.abs(shield.position.y-(.77+.34*guard))<1e-6);
    if (guard>.2) assert.ok(Math.abs(shield.position.x)<1e-6);
  }
  const wrist = read('wristL'), foot = read('footL'), head=read('head');
  const impact = {guard:1,panelHit:.155,reaction:.155,dx:.83,dz:.51};
  actor.arcade(impact,false);
  assert.ok(wrist.distanceTo(read('wristL'))>.01);
  assert.ok(head.distanceTo(read('head'))>.025);
  assert.ok(foot.distanceTo(read('footL'))<.02);
  const angle = shield.rotation.y;
  assert.ok(angle>0);
  actor.arcade({...impact,dx:-.83},false);
  assert.ok(shield.rotation.y<0);
  const sample=panelFrame({},impact,false,.83);
  assert.ok(Math.abs(sample.z-shield.position.z)<1e-6);
  actor.arcade(impact,true);
  assert.equal(shield.rotation.y,0);
  assert.equal(shield.position.z,-.366);
  actor.arcade({guard:1},false);
  assert.ok(read('wristL').distanceTo(wrist)<1e-7);
  actor.arcade(null,false);
  assert.ok(shield.position.equals(original));
});

test('distant group participants read the same beat from the shared eight-key pose atlas',async()=>{
  const citizen = await source('living/operator.glb');
  const officer = await source('albanian-forces/glb/fnsh_officer.glb');
  const officers = ['fnsh','shqiponjat','operacionalja'].map(unit => officer(unit));
  const people = Array.from({length:8}, (_,i) => citizen('civilian',i));
  for (const a of people) attachRig(a,'marcher');
  const scene = new T.Group();
  for (const a of [...people,...officers]) scene.add(a.group);
  const march={elapsed:0,player:{x:0,z:0,vx:0,vz:0},session:startSession(preset('free'))};
  const actor=march.session.crowd.agents.find(a=>a.faction==='marcher');
  actor.duel=pose(.3);
  const camera=new T.PerspectiveCamera(62,.45,.01,260);
  camera.position.set(0,23,0);
  const cast = createDynamicCast(scene,people,officers);
  const weightAt=(step,index)=>{
    actor.duel.action=step;
    cast.draw(march,camera,1/60,0,false);
    const bodies=scene.children.filter(o=>o.isInstancedMesh&&o.morphTexture);
    assert.equal(bodies.length,11);
    const crowd=bodies.filter(b=>b.morphTexture.image.width===9);
    assert.equal(crowd.length,8);
    for(const body of crowd){
      const shapes=body.geometry.morphAttributes.position;
      assert.equal(shapes.length,8);
      assert.ok(shapes[5].array.some((x,i)=>x!==shapes[6].array[i]));
      assert.ok(shapes[6].array.some((x,i)=>x!==shapes[7].array[i]));
    }
    let blends=0;
    for(const b of crowd){
      const {width,data}=b.morphTexture.image;
      for(let i=0;i<b.count;i++) blends+=data[i*width+index+1];
    }
    return blends;
  };
  assert.ok(weightAt(action('chalk',.47),5)>.99);
  assert.equal(weightAt(action('chalk'),6),1);
  assert.equal(weightAt(action('nova'),7),1);
  assert.equal(weightAt(null,7),0);
  cast.dispose();
});
