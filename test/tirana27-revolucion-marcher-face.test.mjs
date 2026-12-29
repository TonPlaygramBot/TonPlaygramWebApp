import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { prepareCityCivilian, CITY_CIVILIAN_URL } from '../webapp/src/games/tiranastreets-november/cityCivilian.ts';
import { canPoseScooterRider } from '../webapp/src/games/tiranastreets-november/scooterRiderPose.ts';
import { marcherFaces } from '../webapp/src/games/tiranastreets-november/revolucion/marcherFace.ts';

async function source(path) {
  const bytes = await readFile(new URL('../webapp/public/assets/' + path, import.meta.url));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'HEADLESS_TEXTURES', loadTexture: async () => new T.Texture() }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
}

test('CC0 face variants share the civilian rig, palette, hair mask and animated head socket', async () => {
  const {scene, animations} = await source('tirana-streets/living/city-civilian.glb');
  const donor = await source('table-tennis/athlete-female.glb');
  const meshes = [];
  scene.traverse(node => { if (node.isSkinnedMesh) meshes.push(node); });
  const trunk = meshes.filter(m => m.parent.name!=='Suit_Head');
  const parts = meshes.map(m => m.geometry);
  const names = meshes.map(m => m.material.name);
  const {skeleton, bindMatrix} = meshes[0];
  for (const mesh of meshes) {
    mesh.geometry.deleteAttribute('color');
    mesh.removeFromParent();
  }
  const hair = donor.scene.getObjectByName('Hair_Buns').geometry;
  const args = [skeleton, parts, names];
  assert.equal(marcherFaces(undefined, ...args), undefined);
  assert.equal(marcherFaces(new T.Group(), ...args), undefined);
  const shape = marcherFaces(donor.scene, ...args);
  assert.ok(shape);
  const head = scene.getObjectByName('Head');
  const body = new T.SkinnedMesh(shape, new T.MeshLambertMaterial());
  body.bind(skeleton,bindMatrix);
  scene.add(body);
  const mixer = new T.AnimationMixer(scene);
  const point = new T.Vector3();
  assert.ok(shape.attributes.position.count < 16000);
  assert.equal(shape.groups.length,0);
  assert.equal(shape.userData.hair.count,hair.attributes.position.count);
  assert.ok(shape.index.array.every(index => index < shape.attributes.position.count));
  const {uv,skinWeight,position} = shape.attributes;
  assert.equal(shape.userData.hair.start + shape.userData.hair.count,position.count);
  const start = trunk.reduce((total,mesh) => total + mesh.geometry.attributes.position.count,0);
  let topSkin=0,topHair=0;
  for (let i=start;i<position.count;i++) {
    if (i>=shape.userData.hair.start) topHair=Math.max(topHair,position.getY(i));
    else topSkin=Math.max(topSkin,position.getY(i));
  }
  assert.ok(topHair>topSkin,'the volunteer hairstyle covers its own scalp');
  assert.ok(position.count - start > 2000);
  for (let i = start; i < position.count; i++) {
    assert.ok([.5,3.5,6.5].includes(uv.getX(i)*8));
    assert.ok(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1) < 1e-6);
  }
  for (const action of ['Idle','Walk']) {
    mixer.stopAllAction();
    mixer.clipAction(T.AnimationClip.findByName(animations,action)).play();
    for (const time of [0,.31,.77]) {
      mixer.setTime(time);
      scene.updateMatrixWorld(true);
      const eyes = new T.Box3();
      const inverse = head.matrixWorld.clone().invert();
      for (let i = start; i < position.count; i++) {
        if (uv.getX(i)*8 !== 6.5) continue;
        body.getVertexPosition(i,point).applyMatrix4(body.matrixWorld).applyMatrix4(inverse);
        eyes.expandByPoint(point);
      }
      assert.ok(Math.abs(eyes.min.x + .06) < .003 && Math.abs(eyes.max.x - .06) < .003);
      assert.ok(eyes.min.y > .088 && eyes.max.y < .129);
      assert.ok(eyes.max.z > .106 && eyes.max.z < .119);
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(scene);
});

test('the street civilian is a single coloured skin with the seated rider rig and moving eyes',async()=>{
  const file=CITY_CIVILIAN_URL.slice('/assets/'.length);
  const {scene,animations}=await source(file);
  assert.deepEqual(animations.map(a=>a.name).sort(),['Idle','Run','Walk']);
  assert.ok(canPoseScooterRider(scene));
  prepareCityCivilian(scene);
  const skins=[];
  scene.traverse(node=>{if(node.isSkinnedMesh)skins.push(node)});
  assert.equal(skins.length,1);
  assert.ok(canPoseScooterRider(scene));
  const [actor]=skins;
  const {position,uv,color,skinIndex,skinWeight}=actor.geometry.attributes;
  assert.ok(actor.material.vertexColors);
  assert.equal(color.count,position.count);
  assert.ok(position.count<6000);
  assert.ok(actor.geometry.index.count/3<10000);
  const eyes=[];
  for(let i=0;i<position.count;i++){
    if(uv.getX(i)*8===6.5)eyes.push(i);
    let sum=0;
    for(let j=0;j<4;j++){
      assert.ok(skinIndex.getComponent(i,j)<actor.skeleton.bones.length);
      sum+=skinWeight.getComponent(i,j);
    }
    assert.ok(Math.abs(sum-1)<1e-5);
  }
  assert.ok(eyes.length>200);
  const mixer=new T.AnimationMixer(scene);
  const head=scene.getObjectByName('Head');
  const point=new T.Vector3();
  let rest;
  for(const clip of animations){
    mixer.stopAllAction();
    mixer.clipAction(clip).play();
    for(const t of [0,.35,.85]){
      mixer.setTime(clip.duration*t);
      scene.updateMatrixWorld(true);
      const box=new T.Box3(),inverse=head.matrixWorld.clone().invert();
      for(const i of eyes)box.expandByPoint(actor.getVertexPosition(i,point).applyMatrix4(actor.matrixWorld).applyMatrix4(inverse));
      rest??=box;
      assert.ok(box.min.distanceTo(rest.min)<1e-5 && box.max.distanceTo(rest.max)<1e-5);
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(scene);
});
