import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { createArenaArmchair, createArenaTable } from '../webapp/src/games/shared/arenaLoungeFurniture.mjs';

const require = createRequire(new URL('../webapp/package.json', import.meta.url));
const { Box3, Group, Vector3, Raycaster } = require('three');
const close = (a,b) => assert.ok(Math.abs(a-b)<.0001, `expected ${a} to equal ${b}`);

test('arena table preserves floor, board height, circular reach and knee space', () => {
  const table = createArenaTable({radius:1.3,surfaceY:.76});
  const box = new Box3().setFromObject(table.group);
  close(box.min.y,0); close(box.max.y,.76);
  close(box.min.x,-1.3); close(box.max.x,1.3);
  table.group.updateMatrixWorld(true);
  const hits = (x,y,z,d) => new Raycaster(new Vector3(x,y,z),new Vector3(...d)).intersectObject(table.group);
  close(hits(0,1,0,[0,-1,0])[0].point.y,.76);
  close(hits(1.2,1,0,[0,-1,0])[0].point.y,.76);
  assert.equal(hits(1.15,.46,0,[1,0,0]).length,0);
  assert.ok(table.group.children.length <= 4);
  table.dispose();
});

test('unbranded original lounge is grounded, padded and fitted to the seat anchor', () => {
  const chair = createArenaArmchair({width:.62,depth:.58,height:1.01,seatY:.46});
  const box = new Box3().setFromObject(chair.group);
  const size = box.getSize(new Vector3());
  close(chair.group.userData.seatTop,.46);
  close(box.min.y,0);
  assert.ok(size.x < .66 && size.x > .54);
  assert.ok(size.z < .62 && size.z > .50);
  assert.ok(size.y < 1.03 && size.y > .96);
  chair.group.updateMatrixWorld(true);
  const torso = new Raycaster(new Vector3(0,.61,.1),new Vector3(0,-1,0)).intersectObject(chair.group);
  close(torso[0].point.y,.46);
  assert.ok(chair.group.children.length <= 5);
  assert.ok(chair.group.children.every(mesh => mesh.geometry.attributes.position.count < 20000));
  chair.dispose();
});

test('rendering resources survive theme switches independently and release once', () => {
  const root = new Group();
  const table = createArenaTable({radius:1,surfaceY:.76});
  const chair = createArenaArmchair({width:.62,depth:.58,height:1.01,seatY:.46});
  root.add(table.group,chair.group);
  const wood = table.group.children.find(mesh => mesh.material.map).material;
  table.setFinish('#483726');
  assert.equal(wood.color.getHexString(),'483726');
  const maps = new Set(chair.group.children.flatMap(mesh => mesh.material.map ?? []));
  assert.equal(maps.size,1);
  let textureDisposed = 0, geoDisposed = 0;
  for(const map of maps) map.addEventListener('dispose',()=>textureDisposed++);
  chair.group.children[0].geometry.addEventListener('dispose',()=>geoDisposed++);
  chair.dispose(); chair.dispose();
  assert.equal(textureDisposed,1); assert.equal(geoDisposed,1);
  assert.deepEqual(root.children,[table.group]);
  table.dispose();
  assert.equal(root.children.length,0);
});

test('Signature finish keeps the exact lounge geometry and adds a non-interactive apron plaque', () => {
  const { DataTexture } = require('three');
  const map = new DataTexture();
  const radius = .693, surfaceY = .61;
  const plain = createArenaTable({radius,surfaceY});
  const signature = createArenaTable({
    radius, surfaceY, finish:'#765138', base:'#443029', accent:'#c7a26d', clothColor:'#4d5947',
    brandPlateTexture:map, signatureId:'arena-signature-cognac'
  });
  const meshes = signature.group.children.filter(mesh => mesh.userData.brandPlateStyle !== 'pool-royal');
  assert.equal(meshes.length, plain.group.children.length);
  meshes.forEach((mesh,index) => assert.deepEqual(mesh.geometry.attributes.position.array,
    plain.group.children[index].geometry.attributes.position.array));
  assert.equal(meshes[0].material.color.getHexString(),'765138');
  assert.ok(meshes.some(mesh => mesh.material.color.getHexString()==='4d5947'));
  assert.equal(signature.group.userData.arenaSignature,'arena-signature-cognac');
  const plaque = signature.group.children.find(mesh => mesh.userData.brandPlateStyle==='pool-royal');
  assert.equal(plaque.material.map,map);
  signature.group.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(signature.group);
  close(bounds.max.x,radius); close(bounds.max.z,radius); close(bounds.max.y,surfaceY); close(bounds.min.y,0);
  const plaqueBox = new Box3().setFromObject(plaque);
  assert.ok(plaqueBox.max.y < surfaceY * .882);
  const centerOfPlaque = plaqueBox.getCenter(new Vector3());
  const out = new Vector3(Math.sin(.43), 0, Math.cos(.43));
  const hit = new Raycaster(centerOfPlaque.clone().addScaledVector(out,.2),out.negate()).intersectObject(plaque);
  assert.deepEqual(hit,[]);
  const center=new Raycaster(new Vector3(0,1,0),new Vector3(0,-1,0)).intersectObject(signature.group);
  close(center[0].point.y,surfaceY);
  let disposed = 0;
  map.addEventListener('dispose',()=>disposed++);
  signature.dispose(); signature.dispose(); plain.dispose();
  assert.equal(disposed,1);
});

test('Signature color changes preserve the Four in a Row armchair physical seat and bounds', () => {
  const dims = {width:.44,depth:.42,height:.74,seatY:.34};
  const plain = createArenaArmchair(dims);
  const signature = createArenaArmchair({...dims,upholstery:'#8b5131',frame:'#443029',accent:'#c7a26d'});
  assert.equal(signature.group.userData.seatTop,plain.group.userData.seatTop);
  assert.deepEqual(new Box3().setFromObject(signature.group), new Box3().setFromObject(plain.group));
  for (const [i,mesh] of signature.group.children.entries()) {
    assert.deepEqual(mesh.geometry.attributes.position.array, plain.group.children[i].geometry.attributes.position.array);
  }
  assert.ok(signature.group.children.some(mesh => mesh.material.color.getHexString()==='8b5131'));
  signature.dispose(); plain.dispose();
});
