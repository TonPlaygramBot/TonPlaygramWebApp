import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from '../webapp/node_modules/three/examples/jsm/utils/SkeletonUtils.js';
import { createArcadePose } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePose.ts';
import { kits, pose } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { arcadeGrip } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeGrip.mjs';
import { ensembleYaw, panelFrame, sampleStreetPose, streetPose } from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';
import { startLight, signalDuration } from '../webapp/src/games/tiranastreets-november/revolucion/mistLight.mjs';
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
  const citizen = await source('living/city-civilian.glb');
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
  march.session=startSession({...preset('free'),count:60});
  cast.draw(march,camera,1/60,0,false);
  const black=scene.children.find(o => o.isInstancedMesh && o.material.name==='Marcher · black cotton');
  assert.equal(black.count,18);
  const fabric=black.material;
  // The same pose atlas serves ordinary and hooded marchers. At distance
  // its centre row must retain cloth hands, covered faces and cool lenses.
  const {width,height,data}=fabric.map.image;
  const pixel=column=>{
    const offset=(Math.floor(height/2)*width+column)*4;
    return data.slice(offset,offset+3);
  };
  assert.ok(Math.max(...pixel(0))<50 && Math.max(...pixel(4))<50);
  assert.ok(pixel(6)[2]>pixel(6)[0]+60);
  let releasedMap=0;
  fabric.map.addEventListener('dispose',()=>releasedMap++);
  for (const requested of [30,60,100,200]) {
    march.session = startSession({...preset('sandbox'),count:requested});
    // Retired session sizes normalize to the supported mobile ceiling.
    const count = Math.min(100,requested);
    assert.equal(march.session.crowd.agents.length,count);
    cast.draw(march,camera,1/60,0,false);
    const bodies = scene.children.filter(o => o.isInstancedMesh && o.morphTexture);
    assert.equal(bodies.length,11);
    assert.notEqual(black.material,fabric);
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
  assert.equal(releasedMap,1);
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
  const make = await source('living/city-civilian.glb');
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
  // The short initial deflection is over. A sustained brace is still
  // visible in the same shoulder and wrist frame as the distant panel.
  const brace={guard:1,novaBrace:.29};
  actor.arcade(brace,false);
  const settled=panelFrame({},brace,false,0);
  assert.ok(settled.seat>0 && settled.z>-.366);
  assert.ok(Math.abs(settled.z-shield.position.z)<1e-6);
  assert.ok(wrist.distanceTo(read('wristL'))>.01);
  assert.ok(foot.distanceTo(read('footL'))<.02);
  actor.arcade(brace,true);
  assert.equal(shield.position.z,-.366);
  actor.arcade({guard:1},false);
  assert.ok(read('wristL').distanceTo(wrist)<1e-7);
  actor.arcade(null,false);
  assert.ok(shield.position.equals(original));
});

test('distant group participants read the same beat from the shared eight-key pose atlas',async()=>{
  const citizen = await source('living/city-civilian.glb');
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

function livePair() {
  const a={id:0,x:0,z:0,yaw:0,unit:'fnsh',faction:'police',duel:pose(0)};
  const p={id:1,x:0,z:-1,yaw:Math.PI,unit:'civilian',faction:'marcher',duel:pose(-Math.PI)};
  const c={ownerId:-1,releasedId:-1,attendingId:-1,marcherId:-1,marcherRisk:0,marcherEffort:0,marcherTug:0};
  return {a,p,c,agents:[a,p]};
}

test('warning, cover and withdrawal have distinct weight shifts on the original police skin',async()=>{
  const make=await source('albanian-forces/glb/fnsh_officer.glb');
  const rig=make('fnsh'), read=attachRig(rig,'police');
  const {a,agents,c}=livePair(), frame=streetPose();
  rig.animate(.2);
  const wrist=read('wristR'), shoe=read('footL'), head=read('head');
  function step(mode,dt=.6,calm=false) {
    a.duel.brain={mode};
    sampleStreetPose(frame,a,agents,c,1,dt,calm);
    rig.arcade(a.duel,calm,c,0,frame);
    assert.ok(read('footL').distanceTo(shoe)<.02,'weight transfers without sliding');
  }
  step('warn');
  assert.ok(read('wristR').y>wrist.y+.33);
  const frozen=read('wristR');
  step('warn',0);
  assert.ok(read('wristR').distanceTo(frozen)<1e-7);
  step('approach');
  assert.ok(read('head').z<head.z-.055);
  const advancing=read('wristR');
  step('cover');
  assert.ok(advancing.distanceTo(read('wristR'))>.055);
  a.duel.withdraw=3.2;
  step('regroup');
  assert.ok(read('head').z>head.z+.054);
  a.duel.withdraw=0;
  a.stamina=7;
  step('regroup');
  assert.ok(read('head').y<head.y-.01);
  step('regroup',.6,true);
  assert.ok(read('head').distanceTo(head)<1e-6);
  assert.ok(read('wristR').distanceTo(wrist)<1e-6);
  a.duel.guard=1;
  step('warn');
  assert.equal(frame.warn,0);
  assert.ok(Math.abs(rig.group.getObjectByName('FNSH shield').position.y-1.11)<1e-6);
});

test('both real skins share one contest beat, followed by detention or a clean release', async()=>{
  const make=await source('albanian-forces/glb/fnsh_officer.glb');
  const citizen=await source('living/city-civilian.glb');
  const left=make('fnsh'), right=citizen('civilian',3);
  const police=attachRig(left,'police'), marcher=attachRig(right,'marcher');
  const {a,p,c,agents}=livePair(), hand=streetPose(), response=streetPose();
  left.animate(.2);
  right.animate(.5);
  const initial=marcher('WristL'), foot=marcher('FootL');
  function draw(beat,calm=false) {
    c.marcherTug=beat;
    sampleStreetPose(hand,a,agents,c,1,1/60,calm);
    sampleStreetPose(response,p,agents,c,1,1/60,calm);
    assert.equal(hand.tug,response.tug);
    left.arcade(a.duel,calm,c,a.id,hand);
    right.arcade(p.duel,calm,c,p.id,response);
    assert.ok(marcher('FootL').distanceTo(foot)<.005);
  }
  Object.assign(c,{attendingId:0,marcherId:1,marcherRisk:.8,marcherEffort:.96});
  a.duel.reach=1;
  for (const z of [-.65,-.8,-1,-1.15]) {
    p.z=z;
    for (const beat of [0,.5,1]) {
      draw(beat);
      const opposite=marcher('WristL').applyAxisAngle(new T.Vector3(0,1,0),response.yaw);
      opposite.z+=z;
      assert.ok(opposite.distanceTo(police('wristR'))<.15,'wrists follow the shared midpoint at '+z);
    }
  }
  const tug=police('head');
  draw(0);
  assert.ok(tug.distanceTo(police('head'))>.043);
  draw(1,true);
  const resting=marcher('WristL');
  draw(0,true);
  assert.ok(resting.distanceTo(marcher('WristL'))<1e-7,'reduced motion suppresses secondary beats');
  c.marcherId=c.attendingId=-1;
  a.duel.reach=0;
  draw(0);
  assert.ok(marcher('WristL').distanceTo(initial)<1e-7,'a cancelled contact instantly frees the rig');
  p.held=true;
  p.heldTime=4.6;
  draw(0);
  assert.ok(marcher('WristL').distanceTo(marcher('WristR'))<.28);
  p.held=false;
  draw(0);
  assert.ok(marcher('WristL').distanceTo(initial)<1e-7);
});

test('Free Protest samples the same officer gestures at distance with bounded normalized weights',async()=>{
  const citizen=await source('living/city-civilian.glb');
  const make=await source('albanian-forces/glb/fnsh_officer.glb');
  const officers=['fnsh','shqiponjat','operacionalja'].map(unit=>make(unit));
  const people=Array.from({length:8},(_,i)=>citizen('civilian',i));
  const [read]=officers.map(actor=>attachRig(actor,'police'));
  const scene=new T.Group();
  for (const actor of [...officers,...people]) scene.add(actor.group);
  const march={elapsed:1,player:{x:0,z:0,vx:0,vz:0},session:startSession(preset('free'))};
  const actor=march.session.crowd.agents[0];
  actor.duel=pose(0);
  actor.duel.brain={mode:'warn'};
  const camera=new T.PerspectiveCamera(62,.45,.01,260);
  camera.position.set(0,23,0);
  const cast=createDynamicCast(scene,people,officers);
  function render(dt) {
    cast.draw(march,camera,dt,0,false);
    const batches=scene.children.filter(o=>o.isInstancedMesh&&o.morphTexture?.image.width===9);
    assert.equal(batches.length,3);
    const sum=[0,0,0];
    for (const mesh of batches) {
      const {data,width}=mesh.morphTexture.image;
      const poses=mesh.geometry.morphAttributes.position;
      assert.ok(poses[5].array.some((x,i)=>x!==poses[6].array[i]));
      assert.ok(poses[6].array.some((x,i)=>x!==poses[7].array[i]));
      for (let i=0;i<mesh.count;i++) {
        const row=data.subarray(i*width,(i+1)*width);
        assert.ok(row.every(n=>n>=-1e-6&&Number.isFinite(n)));
        assert.ok(Math.abs(row.reduce((a,b)=>a+b)-1)<1e-6);
        for (let j=0;j<3;j++) sum[j]+=row[6+j];
      }
    }
    return sum;
  }
  const warning=render(.25);
  assert.ok(warning[0]>.9);
  assert.deepEqual(render(0),warning);
  actor.duel.brain.mode='regroup';
  actor.duel.reach=1;
  assert.equal(render(.25)[1],1);
  actor.duel.reach=0;
  actor.duel.withdraw=2;
  assert.ok(render(.3)[2]>.9);
  march.session=startSession(preset('free'));
  assert.deepEqual(render(.05),[0,0,0]);
  // One visible signal borrows a rig even in overview. No ninth key or
  // second skeleton should be needed to distinguish the event source.
  const emitter=march.session.crowd.agents.filter(a=>a.unit==='fnsh').at(-1);
  emitter.duel=pose(-emitter.yaw);
  const light={...startLight(),phase:'signal',source:'fnsh',emitterId:emitter.id,age:signalDuration};
  march.duel={light};
  const before=structuredClone(march);
  render(.02);
  assert.equal(officers.filter(rig=>rig.group.visible).length,1);
  const presenter=officers[0].group;
  assert.ok(presenter.visible);
  assert.equal(presenter.position.x,emitter.x);
  assert.equal(presenter.position.z,emitter.z);
  const hand=read('wristL');
  assert.ok(hand.y>read('head').y+.21);
  render(0);
  assert.ok(hand.distanceTo(read('wristL'))<1e-7);
  assert.deepEqual(march,before);
  light.phase='arrive'; light.age=.1;
  render(.1);
  assert.ok(presenter.visible && read('wristL').y>read('head').y);
  light.age=.5;
  render(.1);
  assert.equal(presenter.visible,false);
  const batches=scene.children.filter(mesh=>mesh.isInstancedMesh && mesh.morphTexture);
  assert.equal(batches.reduce((n,mesh)=>n+mesh.count,0),march.session.crowd.agents.length);
  light.phase='signal'; light.source='drone'; light.age=signalDuration;
  render(.1);
  assert.equal(presenter.visible,false);
  cast.dispose();
});

test('changing between the atlas and a borrowed rig preserves a marcher’s support leg',async()=>{
  const civilian=await source('living/city-civilian.glb');
  const police=await source('albanian-forces/glb/fnsh_officer.glb');
  const people=Array.from({length:8},(_,i)=>civilian('civilian',i));
  const officers=['fnsh','shqiponjat','operacionalja'].map(unit=>police(unit));
  const scene=new T.Group();
  const samples=new Map();
  for (const person of people) {
    const animate=person.animate;
    person.animate=(...args)=>{
      samples.set(person,args);
      animate(...args);
    };
  }
  const cast=createDynamicCast(scene,people,officers);
  const march={elapsed:1,session:startSession(preset('free')),player:{x:0,z:0,vx:0,vz:0}};
  const actors=march.session.crowd.agents;
  const walker=actors.find(a=>a.side>0 && !a.helper);
  for (const a of actors) Object.assign(a,{x:70,z:60});
  Object.assign(walker,{x:0,z:-2,state:'walk'});
  Object.assign(walker.gait,{stride:1,cycle:.375,run:.6});
  const before=structuredClone(walker.gait);
  const camera=new T.PerspectiveCamera(60,.45,.05,260);
  for (const height of [22,3,22,3]) {
    camera.position.set(0,height,3);
    cast.draw(march,camera,1/30,0,false);
    if (height===3) {
      const near=people.find(a=>a.group.visible);
      const sample=samples.get(near);
      assert.equal(sample[1],1);
      assert.equal(sample[9],.375);
      assert.equal(sample[10],.6);
    } else {
      const matrix=new T.Matrix4();
      let weights;
      for (const mesh of scene.children.filter(m=>m.isInstancedMesh && m.morphTexture)) {
        for (let i=0;i<mesh.count;i++) {
          mesh.getMatrixAt(i,matrix);
          if (matrix.elements[14]!==-2) continue;
          const {width,data}=mesh.morphTexture.image;
          weights=Array.from(data.slice(i*width+1,i*width+5));
        }
      }
      assert.deepEqual(weights,[0,.5,.5,0]);
    }
    assert.deepEqual(walker.gait,before,'rendering must not advance the simulation');
  }
  cast.dispose();
});

test('a travelling camera sees two independent casts without rebaking or changing either simulation', async () => {
  const civilian = await source('living/city-civilian.glb');
  const police = await source('albanian-forces/glb/fnsh_officer.glb');
  const people = Array.from({length:8},(_,i)=>civilian('civilian',i+5));
  const officers = ['fnsh','shqiponjat','operacionalja'].map(unit=>police(unit));
  const scene = new T.Group();
  const cast = createDynamicCast(scene,people,officers);
  const camera = new T.PerspectiveCamera(60,.45,.05,260);
  camera.position.set(0,22,4);
  const march = {elapsed:1,session:startSession(preset('free')), player:{x:0,z:0,vx:0,vz:0}};
  const local = {x:0,y:0,z:0,yaw:0,crowd:march.session.crowd};
  const remote = {x:27,y:.03,z:-16,yaw:Math.PI/2,
    crowd:startSession({...preset('free'),district:1}).crowd};
  const lens=[local,remote];
  const near=local.crowd.agents[0];
  near.duel=pose(0);
  near.duel.flareCue=2.7;
  const before=structuredClone(lens);
  cast.draw(march,camera,1/60,0,false,undefined,lens,true);
  const bodies=scene.children.filter(mesh=>mesh.isInstancedMesh && mesh.morphTexture);
  const count=()=>bodies.reduce((n,b)=>n+b.count,0);
  assert.equal(count(),60);
  const rings=scene.getObjectByName('Recovery · Flaka');
  assert.equal(rings.count,1);
  const atlas=bodies.map(b=>b.morphTexture);
  const matrix=new T.Matrix4();
  const centres=[];
  for (const b of bodies) for (let i=0;i<b.count;i++) {
    b.getMatrixAt(i,matrix);
    centres.push(new T.Vector3().setFromMatrixPosition(matrix));
  }
  for (const a of remote.crowd.agents) {
    const expected=new T.Vector3(27+a.z,.03,-16-a.x);
    assert.ok(centres.some(p=>p.distanceTo(expected)<1e-4));
  }
  cast.draw(march,camera,1/60,0,true,undefined,[remote],true);
  assert.equal(count(),30);
  assert.equal(rings.visible,false);
  cast.draw(march,camera,1/60,0,false,undefined,[],true);
  assert.equal(count(),0);
  cast.draw(march,camera,1/60,0,false,undefined,[remote]);
  assert.equal(count(),60);
  for(const [i,body] of bodies.entries()) assert.equal(body.morphTexture,atlas[i]);
  assert.deepEqual(lens,before);
  cast.dispose();
  assert.equal(scene.children.length,0);
});

test('officer and marcher glance around a passing neighbour, then release their borrowed pose',async()=>{
  for (const [file,kind,seed,rigType,foot] of [
    ['albanian-forces/glb/fnsh_officer.glb','fnsh',undefined,'police','footL'],
    ['living/city-civilian.glb','civilian',3,'marcher','FootL']
  ]) {
    const rig=(await source(file))(kind,seed);
    const read=attachRig(rig,rigType);
    rig.animate(.2);
    const {a,p,agents,c}=livePair();
    const actor=kind==='fnsh'?a:p;
    actor.passing={glance:.63,nod:.17,lean:.91};
    const cue=streetPose();
    const head=rig.group.getObjectByName(kind==='fnsh'?'head':'Head');
    const idle=head.quaternion.clone();
    const shoe=read(foot);
    sampleStreetPose(cue,actor,agents,c,1,1/60,false);
    rig.arcade(actor.duel,false,c,actor.id,cue);
    assert.ok(head.quaternion.angleTo(idle)>.18);
    assert.ok(shoe.distanceTo(read(foot))<1e-6);
    sampleStreetPose(cue,actor,agents,c,1,1/60,true);
    rig.arcade(actor.duel,true,c,actor.id,cue);
    assert.deepEqual(head.quaternion.toArray(),idle.toArray());
  }
});

test('the street stumble keeps real feet planted and continues through the first recovery frame',async()=>{
  const make=await source('albanian-forces/glb/fnsh_officer.glb');
  const citizen=await source('living/city-civilian.glb');
  const officers=['fnsh','shqiponjat','operacionalja'].map(unit=>make(unit));
  const people=Array.from({length:8},(_,i)=>citizen('civilian',i));
  const scene=new T.Group();
  scene.rotation.y=.81;
  scene.position.set(74,1.2,-15);
  for (const actor of [...officers,...people]) {
    scene.add(actor.group);
    attachRig(actor,'seed' in actor?'marcher':'police');
    // Freeze the underlying walk clip at a non-symmetric stance. Only the
    // additional street pose should move the feet between samples.
    actor.animate(.36);
    actor.animate=()=>{};
  }
  const session=startSession(preset('free'));
  const agents=session.crowd.agents;
  const pair=[agents.find(a=>a.unit==='fnsh'),agents.find(a=>a.faction==='marcher')];
  for (const a of agents) Object.assign(a,{x:80,z:60});
  pair.forEach((a,i)=>Object.assign(a,{x:i,z:1,yaw:.61,duel:pose(0),frontRow:undefined}));
  const camera=new T.PerspectiveCamera(62,.45,.01,260);
  camera.position.set(0,3,3);
  const cast=createDynamicCast(scene,people,officers);
  const march={elapsed:1,player:{x:0,z:0,vx:0,vz:0},session};
  function sample(state,stateTime,calm=false) {
    for (const a of pair) Object.assign(a,{state,stateTime});
    cast.draw(march,camera,0,0,calm);
    return [officers[0],people[0]].map(({group},i)=>{
      assert.ok(group.visible);
      const point=name=>group.getObjectByName(name).getWorldPosition(new T.Vector3());
      return {head:point(i?'Head':'head'),feet:['L','R'].map(s=>point((i?'Foot':'foot')+s))};
    });
  }
  const idle=sample('idle',0), down=sample('stumble',.5199), rise=sample('recover',0);
  const reduced=sample('recover',0,true), end=sample('recover',.85);
  cast.dispose();
  for (const [i,base] of idle.entries()) {
    const drift=Math.max(...base.feet.map((p,j)=>Math.abs(p.y-down[i].feet[j].y)));
    const jump=down[i].head.distanceTo(rise[i].head);
    assert.ok(drift<.005,'sole height changed by '+drift);
    assert.ok(jump<.007,'head jumped by '+jump);
    assert.ok(base.head.y-down[i].head.y>.4);
    assert.ok(base.head.distanceTo(end[i].head)<1e-6);
    assert.ok(base.head.distanceTo(reduced[i].head)<1e-6);
  }
});

test('the two NPC rigs separate continuously when the completed detention clears the contact IDs',async()=>{
  const make=await source('albanian-forces/glb/fnsh_officer.glb');
  const citizen=await source('living/city-civilian.glb');
  const left=make('fnsh'), right=citizen('civilian',3);
  const police=attachRig(left,'police'), marcher=attachRig(right,'marcher');
  const {a,p,c,agents}=livePair(), hand=streetPose(), response=streetPose();
  left.animate(.2);
  right.animate(.5);
  const sample=time=>{
    sampleStreetPose(hand,a,agents,c,time,0,false);
    sampleStreetPose(response,p,agents,c,time,0,false);
    left.arcade(a.duel,false,c,a.id,hand);
    right.arcade(p.duel,false,c,p.id,response);
    return [police('wristR'),marcher('WristL'),marcher('WristR')];
  };
  Object.assign(c,{attendingId:0,marcherId:1,marcherRisk:.999,marcherEffort:.8});
  a.duel.reach=1;
  let before=sample(1);
  Object.assign(c,{attendingId:-1,marcherId:-1,marcherRisk:0,marcherEffort:0});
  Object.assign(p,{held:true,heldTime:4.6,yaw:.4});
  a.duel.reach=0;
  let max=0;
  for (let i=1;i<=30;i++) {
    const time=1+i/60;
    const yaw=response.yaw;
    const next=sample(time);
    max=Math.max(max,...next.map((point,j)=>point.distanceTo(before[j])));
    assert.ok(Math.abs(response.yaw-yaw)<.21);
    assert.ok(Math.abs(response.held+response.pair-1)<1e-6);
    assert.deepEqual(sample(time),next,'re-sampling on pause cannot advance the pose');
    before=next;
  }
  assert.ok(max<.08,'largest frame displacement '+max);
  assert.ok(before[1].distanceTo(before[2])<.28);
  assert.equal(response.yaw,p.yaw);
  assert.equal(response.pair,0);
});
