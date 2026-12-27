import { configureTuriLoader } from '../webapp/src/games/shared/careerTuri.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '@babel/parser';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { MeshoptDecoder } from '../webapp/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from '../webapp/node_modules/three/examples/jsm/utils/SkeletonUtils.js';
import { TURI_CHARACTER, TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { MURLAN_CHARACTER_THEMES, DEFAULT_MURLAN_CHARACTER_INDEX } from '../webapp/src/config/murlanCharacterThemes.js';
import { MURLAN_ROYALE_DEFAULT_UNLOCKS } from '../webapp/src/config/murlanInventoryConfig.js';
import { applyTuriSeatedPose } from '../webapp/src/games/shared/turiSeatedPose.js';
import { createTexasTuriSeat } from '../webapp/src/pages/Games/shared/texasTuriSeat.js';
import { saveSeatedHumanBoneRig } from '../webapp/src/pages/Games/shared/seatedHumanActors.js';
import { humanoidBones } from '../webapp/src/games/tiranastreets/street-career/humanoidRig.mjs';

const sources = new Map();
function loadFunctions(path, names, context = {}) {
  let entry = sources.get(path);
  if (!entry) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    entry = { source, ast: parse(source, {sourceType:'module', plugins:['jsx']}) };
    sources.set(path, entry);
  }
  // Domino keeps its character functions inside the per-mount entry point.
  const declarations = path === domino ? entry.ast.program.body.find(node =>
    node.type === 'ExportNamedDeclaration' && node.declaration?.id?.name === 'startDominoRoyal'
  )?.declaration.body.body : entry.ast.program.body;
  assert.ok(declarations, 'Missing Domino mount');
  const code = names.map(name => {
    const declaration = declarations.find(node => node.type === 'FunctionDeclaration' && node.id.name === name);
    assert.ok(declaration, `Missing ${name}`);
    return entry.source.slice(declaration.start, declaration.end);
  }).join('\n');
  return Function(...Object.keys(context), `${code}; return {${names.join(',')}};`)(...Object.values(context));
}
const bytes = readFileSync(new URL(`../webapp/public${TURI_MODEL_URL}`, import.meta.url));
const loader = configureTuriLoader(new GLTFLoader());
loader.register(() => ({ name:'EXT_texture_webp', loadTexture:async () => new THREE.Texture() }));
const template = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
const murlan = 'webapp/src/pages/Games/MurlanRoyaleArena.jsx';
const domino = 'webapp/public/domino-royal-game.js';

test('Murlan adds free, default Turi without shifting existing saved character indexes', () => {
  assert.equal(MURLAN_CHARACTER_THEMES[0].id, 'rpm-current');
  const turi = MURLAN_CHARACTER_THEMES[DEFAULT_MURLAN_CHARACTER_INDEX];
  assert.equal(turi.id, TURI_CHARACTER.id);
  assert.equal(turi.url, TURI_MODEL_URL);
  assert.equal(turi.price, 0);
  assert.equal(turi.preserveOriginalMaterials, true);
  assert.ok(MURLAN_ROYALE_DEFAULT_UNLOCKS.characters.includes(turi.id));
});

test('all three card rigs resolve actual Turi joints rather than head/finger descendants', () => {
  const texas = saveSeatedHumanBoneRig(template);
  const texasBones = {head:texas.head, righthand:texas.rightHand, rightindex:texas.rightIndex[0], leftleg:texas.leftLowerLeg};
  for (const [path, find] of [
    [murlan, loadFunctions(murlan,['findBoneByHints']).findBoneByHints],
    ['Texas Hold’em', (_, [hint])=>texasBones[hint]],
    [domino, loadFunctions(domino,['findDominoBone']).findDominoBone]
  ]) {
    for (const [hint, expected] of [['head','mixamorigHead'],['righthand','mixamorigRightHand'],['rightindex','mixamorigRightHandIndex1'],['leftleg','mixamorigLeftLeg']])
      assert.equal(find(template,[hint])?.name, expected, `${path} ${hint}`);
  }
});

test('Turi seated IK keeps knees ahead, feet lower and hands separated under rotated, scaled seats', () => {
  const instance = cloneSkeleton(template);
  const seat = new THREE.Group();
  seat.position.set(8, 3, -11); seat.rotation.y = 1.2; seat.scale.setScalar(3.13); seat.add(instance);
  const bones = humanoidBones(instance);
  // Existing RPM calf axes turn Turi's feet upwards; the adapter must correct them.
  for (const side of ['left','right']) {
    bones.get(side+'upleg').rotation.x -= Math.PI/2;
    bones.get(side+'leg').rotation.x -= Math.PI/2;
  }
  for (let frame=0; frame<20; frame++) applyTuriSeatedPose(instance);
  const local = name => instance.worldToLocal(bones.get(name).getWorldPosition(new THREE.Vector3()));
  for (const side of ['left','right']) {
    const hip=local(side+'upleg'), knee=local(side+'leg'), foot=local(side+'foot');
    assert.ok(knee.z > hip.z + .2, `${side} knee must point towards table`);
    assert.ok(foot.y < knee.y - .2, `${side} foot must hang below knee`);
    assert.ok(Math.abs(foot.x-hip.x) < .1);
    assert.ok(Math.abs(foot.x-local('hips').x) > Math.abs(hip.x-local('hips').x));
    assert.ok(Math.abs(local(side+'hand').x-knee.x) < .06, 'hands rest above the thighs');
    assert.ok(local(side+'hand').z > local('hips').z + .15);
  }
  assert.ok(local('lefthand').x > local('righthand').x + .2);
});

test('legs-only seating leaves an existing two-hand action pose intact', () => {
  const instance=cloneSkeleton(template), bones=humanoidBones(instance);
  const before=new Map(['leftarm','leftforearm','rightarm','rightforearm'].map(name=>[name,bones.get(name).quaternion.clone()]));
  applyTuriSeatedPose(instance,{arms:false});
  for(const [name,rotation] of before) assert.ok(rotation.angleTo(bones.get(name).quaternion)<1e-6);
});

const texasFit = {chairWidth:1.31625, seatTop:.131625};
function texasSeat(z) {
  const group=new THREE.Group();
  group.position.set(0,.698,z);
  group.rotation.y = z>0 ? Math.PI : 0;
  const chair=new THREE.Mesh(new THREE.BoxGeometry(texasFit.chairWidth,texasFit.seatTop,1.39));
  chair.position.y=texasFit.seatTop/2;
  group.add(chair);
  new THREE.Scene().add(group);
  return {group,chairMeshes:[chair], forward:new THREE.Vector3(0,0,Math.sign(z))};
}

test('Texas mounts the original Turi model for the human seat and preserves all source materials', async () => {
  const requested=[];
  const seats=[texasSeat(-4.8),texasSeat(4.8)];
  const host=createTexasTuriSeat({...texasFit,load:async option=>{ requested.push(option);return template; }});
  assert.equal(host.setPlayers(seats,[{},{}]),null);
  assert.equal(requested.length,0);
  const sourceMaterials=[];
  template.traverse(mesh=>{if(mesh.isMesh)sourceMaterials.push(mesh.material);});
  const colours=sourceMaterials.map(mat=>mat.color.getHex());
  const {actor,rig}=await host.setPlayers(seats,[{},{isHuman:true}]);
  assert.equal(requested.length,1);
  assert.equal(requested[0].id,'turi');
  assert.equal(requested[0].modelUrl,TURI_MODEL_URL);
  assert.ok(rig.rightIndex[0]);
  assert.equal(actor.parent.parent,seats[1].group);
  const mountedMaterials=[];
  actor.traverse(mesh=>{if(mesh.isMesh)mountedMaterials.push(mesh.material);});
  assert.equal(mountedMaterials.length,sourceMaterials.length);
  mountedMaterials.forEach((material,index)=>{
    assert.notEqual(material,sourceMaterials[index]);
    assert.equal(material.map?.source,sourceMaterials[index].map?.source);
    assert.equal(material.color.getHex(),sourceMaterials[index].color.getHex());
    assert.equal(material.color.getHex(),colours[index], 'original and mounted material keep their authored colour');
  });
  const local = bone=>seats[1].group.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
  assert.ok(local(rig.leftLowerLeg).z>.695,'knees beyond seat edge');
  assert.ok(local(rig.leftFoot).y<0);
  const hipsBefore=local(rig.hips);
  seats[1].chairMeshes[0].position.y+=.09;
  host.refit();
  assert.ok(Math.abs(local(rig.hips).y-hipsBefore.y-.09)<.001);
  let releases=0;
  mountedMaterials[0].addEventListener('dispose',()=>releases++);
  await host.setPlayers(seats,[{isHuman:true},{}]);
  assert.equal(actor.parent.parent,seats[0].group);
  assert.equal(requested.length,1,'online seat changes reuse the model');
  host.dispose();
  host.dispose();
  assert.equal(releases,1);
  assert.ok(seats.every(seat=>seat.group.children.length===1));
});

test('Texas leaves the table shot untouched and frames Turi on a manual turn to the chair', async () => {
  const seat=texasSeat(4.8);
  const host=createTexasTuriSeat({...texasFit,load:async()=>cloneSkeleton(template)});
  const {actor,rig}=await host.setPlayers([seat],[{isHuman:true}]);
  for(const portrait of [true,false]){
    for(const sign of [1,-1]){
      const camera=new THREE.PerspectiveCamera(52,portrait?390/844:844/390,.1,80);
      camera.position.set(portrait?.05:-.6,.83+(portrait?1.32:.62),4.8-(portrait?1.16:1.38));
      camera.lookAt(0,.86,0);
      const angle=camera.quaternion.clone(),position=camera.position.clone();
      host.update(camera,0,1,false);
      assert.ok(camera.position.equals(position));
      assert.ok(camera.quaternion.equals(angle));
      assert.equal(actor.parent.visible,false);
      const yaw=THREE.MathUtils.degToRad(175*sign);
      camera.rotateOnWorldAxis(new THREE.Vector3(0,1,0),yaw);
      host.update(camera,yaw,2,false);
      camera.updateMatrixWorld();
      const head=rig.head.getWorldPosition(new THREE.Vector3()).project(camera);
      assert.ok(Math.abs(head.x)<.7 && Math.abs(head.y)<.6 && Math.abs(head.z)<1);
      assert.equal(actor.parent.visible,true);
      host.update(camera,yaw,3,true);
      assert.equal(actor.parent.visible,false);
    }
  }
  host.dispose();
});

test('Texas releases a late GLB without adding it to a closed table', async () => {
  let resolve;
  const pending=new Promise(done=>{resolve=done;});
  const host=createTexasTuriSeat({...texasFit,load:()=>pending});
  const seat=texasSeat(4.8);
  const task=host.setPlayers([seat],[{isHuman:true}]);
  const late=cloneSkeleton(template);
  let disposed=0;
  late.traverse(node=>{if(node.isMesh)node.geometry.addEventListener('dispose',()=>disposed++);});
  host.dispose();
  resolve(late);
  assert.equal(await task,null);
  assert.ok(disposed>0);
  assert.equal(seat.group.children.length,1);
});

test('Texas defers the model for Save Data and loads the local seat once on a rear turn', async () => {
  const seats=[texasSeat(4.8)], players=[{isHuman:true}];
  let attempts=0;
  const manager=createTexasTuriSeat({...texasFit,saveData:true,load:async()=>{
    attempts++;
    return cloneSkeleton(template);
  }});
  const camera=new THREE.PerspectiveCamera();
  assert.equal(manager.setPlayers(seats,players),null);
  manager.update(camera,0,0,false);
  manager.update(camera,Math.PI,1,true);
  assert.equal(attempts,0);
  manager.update(camera,-Math.PI,2,false);
  manager.update(camera,-Math.PI,2.01,false);
  const model=await manager.setPlayers(seats,players);
  assert.equal(attempts,1);
  assert.ok(model.rig.head);
  manager.dispose();
});

test('Domino’s live table loader decodes the Career GLB with its embedded Meshopt rig', async () => {
  let load;
  class LocalLoader extends GLTFLoader {
    async loadAsync(url) {
      assert.equal(url,TURI_MODEL_URL);
      this.register(() => ({name:'EXT_texture_webp',loadTexture:async () => new THREE.Texture()}));
      return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
    }
  }
  const {rebuildDominoCharactersForChairs}=loadFunctions(domino,['rebuildDominoCharactersForChairs'],{
    createTablePlayers:options=>{load=options.load;},
    seatedPlayers:null,occupiedChairs:0,N:2,chairs:[{},{}],visualSeat:i=>i,
    tableG:{},human:0,TABLE_HEIGHT:.71,DOMINO_ONLINE_MODE:false,dominoPassKnockPoint:()=>{},
    GLTFLoader:LocalLoader,MeshoptDecoder
  });
  await rebuildDominoCharactersForChairs();
  const scene=await load(TURI_MODEL_URL);
  assert.equal(scene.getObjectByProperty('isSkinnedMesh',true).skeleton.bones.length,66);
});

test('Domino resolves the local Turi descriptor and never substitutes a placeholder on load failure', async () => {
  const opponent={id:'opponent'};
  const context={human:0,HUMAN_SEAT_INDEX:0,DOMINO_PLAYER_CHARACTER:TURI_CHARACTER,DOMINO_CHARACTER_THEMES:[opponent],dominoCharacterThemeOrder:[0]};
  const {getDominoCharacterThemeForSeat}=loadFunctions(domino,['getDominoCharacterThemeForSeat'],context);
  assert.equal(getDominoCharacterThemeForSeat(0).id,'turi');
  assert.equal(getDominoCharacterThemeForSeat(1),opponent);
  let attempts=0;
  const {loadDominoSeatCharacterTemplate}=loadFunctions(domino,['loadDominoSeatCharacterTemplate'],{
    ...context,getDominoCharacterThemeForSeat,console:{warn(){}},
    loadDominoCharacterTemplate:async()=>{attempts++;throw Error('network offline');},
    buildDominoFallbackCharacterTemplate(){throw Error('No procedural Turi fallback');}
  });
  assert.equal(await loadDominoSeatCharacterTemplate(0),null);
  assert.equal(attempts,1);
});


test('Domino assigns Turi to the actual local online seat from one through four', () => {
  const opponents=Array.from({length:4},(_,index)=>({id:`opponent-${index}`}));
  for(let localSeat=0;localSeat<4;localSeat++) {
    const {getDominoCharacterThemeForSeat}=loadFunctions(domino,['getDominoCharacterThemeForSeat'],{
      human:localSeat,HUMAN_SEAT_INDEX:0,DOMINO_PLAYER_CHARACTER:TURI_CHARACTER,
      DOMINO_CHARACTER_THEMES:opponents,dominoCharacterThemeOrder:[0,1,2,3]
    });
    for(let seat=0;seat<4;seat++) {
      assert.equal(getDominoCharacterThemeForSeat(seat),seat===localSeat?TURI_CHARACTER:opponents[seat]);
    }
  }
});
