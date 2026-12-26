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
const {verifyRinkAsset,createRinkPlayer} = await import(pathToFileURL(join(dir,'players.mjs')));
const {playfieldWidth:width,playfieldHeight:length,surfaceY} = AIR_HOCKEY_DIMENSIONS;
const {floorY,outerLength} = arenaTableMetrics({w:width,h:length});
const dimensions = {width,length,surfaceY,outerLength,floorY:surfaceY+floorY};
const opponent = listArenaCharacters('airhockey','sport-local-opponent')
  .find(c => c.id === 'neutral-detail-athletic-v1');

test('the two admitted skinned players reach their own mallets across the live rink', async () => {
  assert.ok(opponent);
  assert.notEqual(opponent.modelUrl,TURI_CHARACTER.modelUrl);
  const scene = new T.Scene(), table = new T.Group();
  table.position.y = surfaceY;
  scene.add(table);
  const actors = [];
  const gripHeight = width*.072*.94;
  for (const [away,source] of [[false,TURI_CHARACTER],[true,opponent]]) {
    const file = await readFile(join(webapp,'public',source.modelUrl));
    const bytes = file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
    assert.equal(await verifyRinkAsset(bytes,away),true);
    assert.equal(await verifyRinkAsset(bytes,!away),false);
    const corrupt = bytes.slice(0);
    new Uint8Array(corrupt)[128] ^= 1;
    assert.equal(await verifyRinkAsset(corrupt,away),false);
    const loader = new GLTFLoader();
    loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
    const {scene:model} = await loader.parseAsync(bytes,'');
    assert.throws(()=>createRinkPlayer(model,dimensions,!away,2));
    const actor = createRinkPlayer(model,dimensions,away,2);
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
    for (const x of [-width/2+radius,0,width/2-radius]) {
      for (const z of [radius,9,15,25,35,45,length/2-radius]){
        mallet.position.set(x,0,z*side);
        const start = mallet.position.clone();
        actor.update(mallet,gripHeight);
        const grip = mallet.getWorldPosition(new T.Vector3());
        grip.y += gripHeight;
        const contact = humanoidPalmPoint(actor.bones,'right');
        assert.ok(contact.distanceTo(grip)<.1,source.id+' at '+x+','+z+' missed by '+contact.distanceTo(grip));
        assert.ok(mallet.position.equals(start));
        actor.update(mallet,gripHeight);
        assert.ok(contact.equals(humanoidPalmPoint(actor.bones,'right')));
        assert.ok(feet.every((b,i)=>Math.abs(b.getWorldPosition(new T.Vector3()).y-ground[i])<.1));
        for (const bone of actor.bones.values()) assert.ok(bone.matrixWorld.elements.every(Number.isFinite));
      }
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
