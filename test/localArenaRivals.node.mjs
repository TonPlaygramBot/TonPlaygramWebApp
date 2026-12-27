import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '@babel/parser';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from '../webapp/node_modules/three/examples/jsm/utils/SkeletonUtils.js';
import { ARENA_CIVILIAN_CHARACTERS as roster } from '../webapp/src/config/arenaCivilianCharacters.mjs';
import { loadLocalRivals } from '../webapp/src/games/shared/localRivals.mjs';
import { saveBoneRig, applySeatedBoardPose } from '../webapp/src/games/chess/seatedHumanRig.ts';
import { applyLudoSeatedHumanPose } from '../webapp/src/utils/ludoSeatedPose.js';
import { createTablePlayers } from '../webapp/src/pages/Games/shared/tablePlayers.js';
import { murlanSeatGrip } from '../webapp/src/pages/Games/shared/murlanSeatGrip.js';

const bytes = path => readFileSync(new URL('../webapp/public' + path, import.meta.url));
const loader = new GLTFLoader();
loader.register(() => ({ name: 'HEADLESS_TEXTURES', loadTexture: async () => new T.Texture() }));
const model = async bytes => (await loader.parseAsync(bytes,'')).scene;
const device = { deviceMemory: 8, hardwareConcurrency: 6 };
const options = { device, parse: model, fetcher: async path => new Response(bytes(path)) };
const v = () => new T.Vector3();

test('local leases respect saver, corrupt data, cancellation and ownership', async () => {
  for (const spec of [{deviceMemory:2},{connection:{saveData:true}},{hardwareConcurrency:2}]) {
    assert.equal(loadLocalRivals('snake',[1],{device:spec}),null);
  }
  const job = Promise.withResolvers();
  const cancelled = loadLocalRivals('ludobattleroyal',[1],{...options,fetcher:()=>job.promise});
  cancelled.dispose();
  job.resolve(new Response(new Uint8Array(4)));
  await cancelled.ready;
  assert.equal(cancelled.take(1),undefined);
  const corrupt = loadLocalRivals('murlanroyale',[1],{...options,fetcher:()=>new Response(new Uint8Array(600))});
  await corrupt.ready;
  assert.equal(corrupt.take(1),undefined);
  corrupt.dispose();
  assert.equal(loadLocalRivals('airhockey',[1],options),null);
});

test('each verified opponent sits upright and keeps separate hands in Chess and Ludo',async()=>{
  const src=readFileSync(new URL('../webapp/src/pages/Games/LudoBattleRoyal.jsx',import.meta.url),'utf8');
  const ast=parse(src,{sourceType:'module',plugins:['jsx']});
  const names=['normalizeBoneName','findBoneByNeedle','findBoneChainByNeedle','saveBoneRig'];
  const code=names.map(name=>{const n=ast.program.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name===name);return src.slice(n.start,n.end);}).join('\n');
  const saveLudo=Function('THREE',code+';return saveBoneRig;')(T);
  for (const [i,c] of roster.entries()) {
    const owner=loadLocalRivals('chessbattleroyal',[1],{...options,random:()=> (i+.5)/15});
    await owner.ready;
    const {root,profile}=owner.take(1);
    assert.equal(c.id,profile.id);
    assert.equal(owner.take(1),undefined);
    let disposals=0;
    root.getObjectByProperty('isSkinnedMesh',true).geometry.addEventListener('dispose',()=>disposals++);
    for(const [save,pose] of [[saveBoneRig,applySeatedBoardPose],[saveLudo,applyLudoSeatedHumanPose]]) {
      const actor=clone(root), seat=new T.Group();
      seat.rotation.y=1.7;seat.scale.setScalar(2.35);seat.add(actor);
      const rig=save(actor);
      const point=bone=>actor.worldToLocal(bone.getWorldPosition(v()));
      for (const mode of ['idle','reachPiece','idle']) {
        pose(rig,mode,.7,.55,{}, {}, true);
        for (const side of ['left','right']) {
          const hip=point(rig[side+'UpperLeg']), knee=point(rig[side+'LowerLeg']),foot=point(rig[side+'Foot']);
          assert.ok(knee.z>hip.z+.14 && foot.y<knee.y-.14,profile.id+' '+mode+' '+side);
          assert.equal(rig[side+'Index'].length,3);
        }
        assert.ok(point(rig.leftHand).distanceTo(point(rig.rightHand))>.10,profile.id);
      }
    }
    owner.dispose();owner.dispose();
    assert.equal(disposals,1);
  }
});

test('all 15 replace the fallback actor at live Domino and Murlan seats without moving the hand slots',async()=>{
  for (const kind of ['domino','murlan']) for (const [i,c] of roster.entries()) {
    const parent=new T.Group(),chairs=[new T.Group(),new T.Group()];
    chairs[1].position.z=2;chairs[1].rotation.y=Math.PI;
    const table=createTablePlayers({parent,chairs,human:0,kind,tableHeight:.76,
      handStyle:kind==='murlan'?murlanSeatGrip:null,
      load: url=>model(Uint8Array.from(bytes(url)).buffer),
      localRivals:{...options,random:()=> (i+.5)/15}});
    await Promise.all([table.ready,table.rivalsReady]);
    const before=v(),after=v();
    table.slot(1,1,4,before);
    const camera=new T.PerspectiveCamera();camera.position.z=-4;
    table.update(250,camera,1);
    table.slot(1,1,4,after);
    assert.deepEqual(before,after);
    const actor=parent.getObjectByName('Arena · '+c.id);
    assert.ok(actor,kind+' '+c.id);
    assert.equal(actor.userData.boardHumanModel,c.url);
    assert.ok(actor.getObjectByProperty('isSkinnedMesh',true));
    const hand=actor.getObjectByName('mixamorigRightHand');
    assert.ok(hand.getWorldPosition(v()).toArray().every(Number.isFinite));
    table.dispose();assert.equal(parent.children.length,0);
  }
});

test('closing a game during a verified decode releases the late model exactly once', async () => {
  const started = Promise.withResolvers(), parsed = Promise.withResolvers();
  const owner = loadLocalRivals('domino-royal', [1], {
    ...options, random: () => 0,
    parse: async bytes => {
      started.resolve(bytes);
      return parsed.promise;
    }
  });
  const bytes = await started.promise;
  owner.dispose();
  const scene = await model(bytes);
  let releases = 0;
  scene.getObjectByProperty('isSkinnedMesh', true).geometry.addEventListener('dispose', () => releases++);
  parsed.resolve(scene);
  await owner.ready;
  assert.equal(owner.take(1), undefined);
  assert.equal(releases, 1);
});
