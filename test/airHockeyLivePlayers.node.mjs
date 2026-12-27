import { configureTuriLoader } from '../webapp/src/games/shared/careerTuri.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { build } from '../webapp/node_modules/esbuild/lib/main.js';
import { humanoidPalmPoint } from '../webapp/src/games/tiranastreets/street-career/humanoidHands.mjs';
import { arenaTableMetrics } from '../webapp/src/components/airHockey/arenaTable.mjs';
import { AIR_HOCKEY_DIMENSIONS } from '../webapp/src/components/airHockey/model.ts';
import { TURI_CHARACTER } from '../webapp/src/config/playerCharacter.js';
import { listArenaCharacters } from '../webapp/src/config/arenaCivilianCharacters.mjs';

const webapp = fileURLToPath(new URL('../webapp/', import.meta.url));
const dir = await mkdtemp(join(webapp, '.air-hockey-players-'));
after(() => rm(dir, {recursive:true,force:true}));
await build({entryPoints:[join(webapp,'src/components/airHockey/livePlayers.ts')],outfile:join(dir,'players.mjs'),
  bundle:true,format:'esm',platform:'node',external:['three','three/*'],logLevel:'silent'});
const {verifyRinkAsset,createRinkPlayer,mountRinkPlayers} = await import(pathToFileURL(join(dir,'players.mjs')));
const {playfieldWidth:width,playfieldHeight:length,surfaceY} = AIR_HOCKEY_DIMENSIONS;
const {floorY,outerLength} = arenaTableMetrics({w:width,h:length});
const dimensions = {width,length,surfaceY,outerLength,floorY:surfaceY+floorY};
const opponents = listArenaCharacters('airhockey','sport-local-opponent');

test('Turi and both local rivals track the puck without losing their mallet grips', async () => {
  assert.deepEqual(opponents.map(c => c.id).sort(), ['neutral-detail-athletic-v1','neutral-detail-female-v1']);
  const scene = new T.Scene(), table = new T.Group();
  table.position.y = surfaceY;
  scene.add(table);
  const actors = [];
  const gripHeight = width*.072*.94;
  for (const source of [TURI_CHARACTER,...opponents]) {
    const away = source !== TURI_CHARACTER;
    const file = await readFile(join(webapp,'public',source.modelUrl));
    const bytes = file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
    assert.equal(await verifyRinkAsset(bytes,away,source.id),true);
    assert.equal(await verifyRinkAsset(bytes,!away),false);
    const other = opponents.find(c => c.id !== source.id);
    assert.equal(await verifyRinkAsset(bytes,true,other.id),false);
    const corrupt = bytes.slice(0);
    new Uint8Array(corrupt)[128] ^= 1;
    assert.equal(await verifyRinkAsset(corrupt,away,source.id),false);
    const loader = configureTuriLoader(new GLTFLoader());
    loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
    const {scene:model} = await loader.parseAsync(bytes,'');
    assert.throws(()=>createRinkPlayer(model,dimensions,!away,2));
    assert.throws(()=>createRinkPlayer(model,dimensions,true,2,other.id));
    const actor = createRinkPlayer(model,dimensions,away,2,source.id);
    actors.push(actor);
    scene.add(actor.root);
    assert.equal(actor.root.userData.characterId,source.id);
    const side = away ? -1 : 1;
    assert.ok(actor.root.position.z*side > outerLength/2);
    assert.equal(actor.root.position.y,dimensions.floorY);
    const mallet = new T.Group();
    table.add(mallet);
    const feet = ['leftfoot','rightfoot'].map(name=>actor.bones.get(name));
    const ground = feet.map(bone=>bone.getWorldPosition(new T.Vector3()).y);
    const radius = width*.072;
    const unit = width / 1.2;
    const bonePoint = name => actor.bones.get(name).getWorldPosition(new T.Vector3());
    // Measure wrist flexion from the authored forearm and metacarpal.
    // Joint-local Euler angles are not interchangeable across these GLBs.
    const flexion = hand => {
      const wrist = bonePoint(hand+'hand');
      const forearm = wrist.clone().sub(bonePoint(hand+'forearm'));
      return T.MathUtils.radToDeg(forearm.angleTo(bonePoint(hand+'handmiddle1').sub(wrist)));
    };
    for (const x of [-width/2+radius,0,width/2-radius]) {
      for (const z of [0,radius,9,15,25,35,45,length/2-radius]){
        mallet.position.set(x,0,z*side);
        const start = mallet.position.clone();
        actor.update(mallet,gripHeight);
        const grip = mallet.getWorldPosition(new T.Vector3());
        grip.y += gripHeight;
        const contact = humanoidPalmPoint(actor.bones,'right');
        assert.ok(contact.distanceTo(grip)<.1,source.id+' at '+x+','+z+' missed by '+contact.distanceTo(grip));
        assert.ok(mallet.position.equals(start));
        assert.ok(flexion('left') < 25, source.id+' folds the free wrist at '+x+','+z);
        assert.ok(flexion('right') < 55, source.id+' folds the grip at '+x+','+z);
        for (const bone of ['leftforearm','lefthand']) {
          assert.ok(bonePoint(bone).y > surfaceY + .095*unit, source.id+' lowers '+bone+' into the rink');
        }
        actor.update(mallet,gripHeight);
        assert.ok(contact.equals(humanoidPalmPoint(actor.bones,'right')));
        const puck = new T.Vector3(-width/2,surfaceY,0);
        const look = () => new T.Vector3(0,0,1)
          .applyQuaternion(actor.bones.get('head').getWorldQuaternion(new T.Quaternion()));
        actor.followPuck(puck,1000);
        const left = look();
        puck.x = width/2;
        actor.followPuck(puck,0);
        assert.ok(left.distanceTo(look()) < 1e-6);
        actor.followPuck(puck,16);
        const between = look();
        actor.followPuck(puck,1000);
        const right = look();
        assert.ok(left.x < between.x && between.x < right.x, source.id+' looks toward the puck');
        assert.ok(right.y < 0 && right.z * side < 0);
        assert.ok(contact.equals(humanoidPalmPoint(actor.bones,'right')));
        assert.ok(feet.every((b,i)=>Math.abs(b.getWorldPosition(new T.Vector3()).y-ground[i])<.1));
        for (const bone of actor.bones.values()) assert.ok(bone.matrixWorld.elements.every(Number.isFinite));
      }
    }
    // Sweep the lunge continuously and catch sudden wrist flips or loss
    // of contact between the stationary samples, including the last radius.
    const wrists = ['lefthand','righthand'].map(name => actor.bones.get(name));
    const previous = wrists.map(bone => bone.quaternion.clone());
    for (let step = 0; step <= 64; step++) {
      mallet.position.set(0,0,side * (length/2-radius) * step/64);
      actor.update(mallet,gripHeight);
      const target = mallet.getWorldPosition(new T.Vector3());
      target.y += gripHeight;
      assert.ok(humanoidPalmPoint(actor.bones,'right').distanceTo(target) < .001*unit);
      wrists.forEach((bone,index) => {
        if (step) assert.ok(previous[index].angleTo(bone.quaternion) < T.MathUtils.degToRad(10));
        previous[index].copy(bone.quaternion);
      });
    }
  }
  assert.notEqual(actors[0].bones.get('hips'),actors[1].bones.get('hips'));
  for (const actor of actors) {
    const skin=actor.model.getObjectByProperty('isSkinnedMesh',true);
    let releases=0;
    skin.geometry.addEventListener('dispose',()=>releases++);
    actor.dispose();
    actor.dispose();
    assert.equal(releases,1);
    assert.equal(actor.root.parent,null);
  }
});

test('a blocked storage API and a failed seat do not consume the local rival rotation', async t => {
  const storage = Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,get(){ throw Error('Storage denied'); }});
  t.after(() => {
    if (storage) Object.defineProperty(globalThis,'sessionStorage',storage);
    else delete globalThis.sessionStorage;
  });
  const parse = GLTFLoader.prototype.parseAsync;
  t.mock.method(GLTFLoader.prototype,'parseAsync',function(bytes,path) {
    this.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
    return parse.call(this,bytes,path);
  });
  const requests = [];
  let missing = true;
  t.mock.method(globalThis,'fetch',async url => {
    requests.push(url);
    if (missing || url === TURI_CHARACTER.modelUrl) return new Response(null,{status:404});
    return new Response(await readFile(join(webapp,'public',url)));
  });
  const renderer = {extensions:{has:()=>false},capabilities:{getMaxAnisotropy:()=>2}};
  const parent = new T.Group(), puck = new T.Group();
  const start = () => mountRinkPlayers(renderer,parent,dimensions,new T.Group(),new T.Group(),width*.072*.94,puck);
  const failed = start();
  await new Promise(resolve=>setImmediate(resolve));
  failed.update(16);
  assert.equal(parent.children.length,0);
  failed.dispose();
  missing = false;
  for (const id of ['neutral-detail-female-v1','neutral-detail-athletic-v1']) {
    const scene = start();
    await t.waitFor(()=>assert.equal(parent.children.length,1),{timeout:15000});
    assert.equal(parent.children[0].userData.characterId,id);
    scene.update(16);
    scene.dispose();
    assert.equal(parent.children.length,0);
  }
  const {modelUrl:female} = opponents.find(c=>c.id==='neutral-detail-female-v1');
  const {modelUrl:athletic} = opponents.find(c=>c.id==='neutral-detail-athletic-v1');
  assert.deepEqual(requests,[female,female,athletic].flatMap(r=>[TURI_CHARACTER.modelUrl,r]));
});
