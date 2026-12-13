import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { marcherFaces } from '../webapp/src/games/tiranastreets-november/revolucion/marcherFace.ts';

async function source(path) {
  const bytes = await readFile(new URL('../webapp/public/assets/' + path, import.meta.url));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'HEADLESS_TEXTURES', loadTexture: async () => new T.Texture() }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
}

test('CC0 face variants share the operator rig, palette, hair mask and animated head socket', async () => {
  const {scene, animations} = await source('tirana-streets/living/operator.glb');
  const donor = await source('table-tennis/athlete-female.glb');
  const meshes = [];
  scene.traverse(node => { if (node.isSkinnedMesh) meshes.push(node); });
  const parts = meshes.map(m => m.geometry);
  const names = meshes.map(m => m.material.name);
  const {skeleton, bindMatrix} = meshes[0];
  for (const mesh of meshes) {
    mesh.geometry.deleteAttribute('color');
    mesh.removeFromParent();
  }
  const hair = parts[names.indexOf('Hair')].clone();
  const args = [skeleton, parts, names, hair];
  assert.equal(marcherFaces(undefined, ...args), undefined);
  assert.equal(marcherFaces(new T.Group(), ...args), undefined);
  const {short, long} = marcherFaces(donor.scene, ...args);
  assert.notDeepEqual(short.attributes.position.array, long.attributes.position.array);
  const head = scene.getObjectByName('Head');
  const body = new T.SkinnedMesh(short, new T.MeshLambertMaterial());
  body.bind(skeleton,bindMatrix);
  scene.add(body);
  const mixer = new T.AnimationMixer(scene);
  const point = new T.Vector3();
  for (const shape of [short,long]) {
    assert.ok(shape.attributes.position.count < 16000);
    assert.equal(shape.groups.length,0);
    assert.equal(shape.userData.hair.count,hair.attributes.position.count);
    assert.ok(shape.index.array.every(index => index < shape.attributes.position.count));
    const {uv,skinWeight,position} = shape.attributes;
    const start = shape.userData.hair.start + shape.userData.hair.count + parts[names.lastIndexOf('Suit')].attributes.position.count;
    assert.ok(position.count - start > 2000);
    for (let i = start; i < position.count; i++) {
      assert.ok([.5,3.5,6.5].includes(uv.getX(i)*8));
      assert.ok(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1) < 1e-6);
    }
    body.geometry = shape;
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
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(scene);
});
